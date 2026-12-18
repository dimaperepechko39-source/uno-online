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
  picture: string | null;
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

/** Keeps the game's nickname equal to the shared account's one, when it is free here. */
async function syncNickname(profile: SsoProfile) {
  const [link] = await db
    .select({ userId: schema.authAccounts.userId })
    .from(schema.authAccounts)
    .where(and(eq(schema.authAccounts.providerId, SSO_PROVIDER), eq(schema.authAccounts.accountId, profile.sub)))
    .limit(1);
  if (!link || !profile.nickname) return;
  const taken = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(sql`lower(${schema.users.nickname}) = lower(${profile.nickname})`, ne(schema.users.id, link.userId)))
    .limit(1);
  if (taken.length) return;
  await db
    .update(schema.users)
    .set({ nickname: profile.nickname, name: profile.nickname, updatedAt: new Date() })
    .where(eq(schema.users.id, link.userId));
}

/** "Sign in with web.if.ua": the portal's accounts service, through better-auth's genericOAuth. */
export function ssoProviderConfig(): GenericOAuthConfig {
  const userInfoUrl = `${SSO_INTERNAL_URL}/api/sso/userinfo`;
  return {
    providerId: SSO_PROVIDER,
    name: 'web.if.ua',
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
      await syncNickname(p).catch((e) => console.error('SSO nickname sync failed', e));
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
