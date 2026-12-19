import { and, eq, ne, sql } from 'drizzle-orm';
import type { GenericOAuthConfig } from 'better-auth/plugins/generic-oauth';
import { db, schema } from './db';
import { SSO_CLIENT_ID, SSO_CLIENT_SECRET, SSO_INTERNAL_URL, SSO_URL } from './env';

export const SSO_PROVIDER = 'webifua';

interface SsoProfile {
  sub: string;
  email: string;
  email_verified: boolean;
  nickname: string;
  role?: string;
  picture: string | null;
}

/** What the shared admin on web.if.ua decides for a player: the same in every game. */
export interface SsoUserState {
  sub: string;
  nickname?: string;
  role?: string;
  banned?: boolean;
}

const ROLES = ['user', 'moderator', 'admin'];

async function linkedUserId(sub: string): Promise<string | null> {
  const [link] = await db
    .select({ userId: schema.authAccounts.userId })
    .from(schema.authAccounts)
    .where(and(eq(schema.authAccounts.providerId, SSO_PROVIDER), eq(schema.authAccounts.accountId, sub)))
    .limit(1);
  return link?.userId ?? null;
}

/**
 * Applies the shared account's nickname, role and ban to the player here.
 * Returns false when this game has never seen the player.
 */
export async function applySsoState(state: SsoUserState): Promise<boolean> {
  const userId = await linkedUserId(state.sub);
  if (!userId) return false;
  const set: Partial<typeof schema.users.$inferInsert> = {};
  if (state.nickname) {
    const taken = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(and(sql`lower(${schema.users.nickname}) = lower(${state.nickname})`, ne(schema.users.id, userId)))
      .limit(1);
    if (!taken.length) Object.assign(set, { nickname: state.nickname, name: state.nickname });
  }
  if (state.role && ROLES.includes(state.role)) {
    // ADMIN_EMAILS of this game still make admins; the shared role never takes that away.
    const [u] = await db.select({ role: schema.users.role, email: schema.users.email }).from(schema.users).where(eq(schema.users.id, userId));
    const localAdmin = (process.env.ADMIN_EMAILS ?? '').toLowerCase().split(',').map((e) => e.trim()).includes(u?.email.toLowerCase() ?? '');
    if (!(localAdmin && u?.role === 'admin')) set.role = state.role;
  }
  if (typeof state.banned === 'boolean') set.banned = state.banned;
  if (Object.keys(set).length) await db.update(schema.users).set({ ...set, updatedAt: new Date() }).where(eq(schema.users.id, userId));
  if (state.banned) await db.delete(schema.userSessions).where(eq(schema.userSessions.userId, userId));
  return true;
}

// Profiles seen at sign-in, applied once the account link exists (first sign-in creates it later).
const g = globalThis as unknown as { unoSsoProfiles?: Map<string, SsoUserState> };
const pending = (g.unoSsoProfiles ??= new Map());

/** Called when the webifua account link is created for a new or older player here. */
export async function applyPendingSso(sub: string): Promise<void> {
  const state = pending.get(sub);
  pending.delete(sub);
  if (state) await applySsoState(state);
}

/** True when this player's account here is joined to a shared web.if.ua account. */
export async function usesSso(userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: schema.authAccounts.id })
    .from(schema.authAccounts)
    .where(and(eq(schema.authAccounts.userId, userId), eq(schema.authAccounts.providerId, SSO_PROVIDER)))
    .limit(1);
  return rows.length > 0;
}

/** "Sign in with web.if.ua": the portal's accounts service, through better-auth's genericOAuth. */
export function ssoProviderConfig(): GenericOAuthConfig {
  const userInfoUrl = `${SSO_INTERNAL_URL}/api/sso/userinfo`;
  return {
    providerId: SSO_PROVIDER,
    name: 'WEB GAME online',
    clientId: SSO_CLIENT_ID,
    clientSecret: SSO_CLIENT_SECRET,
    authorizationUrl: `${SSO_URL}/api/sso/authorize`,
    tokenUrl: `${SSO_INTERNAL_URL}/api/sso/token`,
    userInfoUrl,
    scopes: ['profile', 'email'],
    pkce: true,
    authentication: 'post',
    async getUserInfo(tokens) {
      if (!tokens.accessToken) return null;
      const res = await fetch(userInfoUrl, { headers: { Authorization: `Bearer ${tokens.accessToken}` }, cache: 'no-store' });
      if (!res.ok) return null;
      const p = (await res.json()) as SsoProfile;
      const state = { sub: p.sub, nickname: p.nickname, role: p.role, banned: false };
      pending.set(p.sub, state);
      await applySsoState(state).catch((e) => console.error('SSO profile sync failed', e));
      return {
        id: p.sub,
        sub: p.sub,
        email: p.email,
        emailVerified: p.email_verified,
        name: p.nickname,
        image: p.picture ?? undefined,
        nickname: p.nickname,
      };
    },
    mapProfileToUser: (p) => ({ name: String(p.nickname ?? p.name ?? ''), nickname: String(p.nickname ?? p.name ?? '') }),
  };
}
