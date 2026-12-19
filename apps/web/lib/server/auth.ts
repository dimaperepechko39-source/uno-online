import { hash, verify } from '@node-rs/argon2';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { genericOAuth } from 'better-auth/plugins/generic-oauth';
import { eq, sql } from 'drizzle-orm';
import { normalizeNickname, validateNickname, NICKNAME_MAX } from '@/lib/nickname';
import { hasBannedWord } from './chatFilter';
import { db, schema } from './db';
import { BASE_URL, authSecret } from './env';
import { actionMail, sendMail } from './mail';
import { getSecrets, getSystemSettings, settingsVersion } from './settings';
import { SSO_PROVIDER, applyPendingSso, ssoProviderConfig } from './sso';

async function nicknameTaken(nickname: string): Promise<boolean> {
  const rows = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(sql`lower(${schema.users.nickname}) = lower(${nickname})`)
    .limit(1);
  return rows.length > 0;
}

/** For Google/Twitch sign-ups: make a valid, free nickname from the profile name. */
async function generateNickname(base: string): Promise<string> {
  let clean = normalizeNickname(base)
    .replace(/[^\p{L}\p{N}_.-]/gu, '')
    .slice(0, NICKNAME_MAX - 5);
  if ([...clean].length < 3 || (await hasBannedWord(clean))) clean = 'player';
  if (!(await nicknameTaken(clean))) return clean;
  for (let i = 0; i < 50; i++) {
    const candidate = `${clean}_${Math.floor(1000 + Math.random() * 9000)}`;
    if (!(await nicknameTaken(candidate))) return candidate;
  }
  return `player_${Date.now().toString(36)}`;
}

function logMailError(error: unknown) {
  console.error('Failed to send email', error);
}

/** Emails listed in ADMIN_EMAILS become admins when they sign in (to create the first admin). */
function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export interface Providers {
  google: { clientId: string; clientSecret: string } | null;
  twitch: { clientId: string; clientSecret: string } | null;
  emailSignup: boolean;
}

/** Which sign-in methods are on, from the admin panel and the environment. */
export async function getProviders(): Promise<Providers> {
  const [secrets, system] = await Promise.all([getSecrets(), getSystemSettings()]);
  return {
    google:
      system.googleEnabled && secrets.googleClientId && secrets.googleClientSecret
        ? { clientId: secrets.googleClientId, clientSecret: secrets.googleClientSecret }
        : null,
    twitch:
      system.twitchEnabled && secrets.twitchClientId && secrets.twitchClientSecret
        ? { clientId: secrets.twitchClientId, clientSecret: secrets.twitchClientSecret }
        : null,
    emailSignup: system.emailSignupEnabled,
  };
}

function buildAuth(providers: Providers) {
  return betterAuth({
  appName: 'UNO Online',
  baseURL: BASE_URL,
  secret: authSecret(),
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      users: schema.users,
      user_sessions: schema.userSessions,
      auth_accounts: schema.authAccounts,
      verifications: schema.verifications,
    },
  }),
  user: {
    modelName: 'users',
    additionalFields: {
      nickname: { type: 'string', required: false, input: true },
      role: { type: 'string', required: false, input: false, defaultValue: 'user' },
      banned: { type: 'boolean', required: false, input: false, defaultValue: false },
      soundEnabled: { type: 'boolean', required: false, input: false, defaultValue: true },
      notificationsEnabled: { type: 'boolean', required: false, input: false, defaultValue: true },
      streamerMode: { type: 'boolean', required: false, input: false, defaultValue: false },
      cardBack: { type: 'string', required: false, input: false, defaultValue: 'classic' },
      rating: { type: 'number', required: false, input: false, defaultValue: 1000 },
    },
  },
  session: { modelName: 'user_sessions' },
  account: {
    modelName: 'auth_accounts',
    accountLinking: {
      enabled: true,
      // web.if.ua: the shared account for all games; an older account here with the same
      // (confirmed) email is joined to it, so its rating and stats stay.
      trustedProviders: [SSO_PROVIDER, 'google', 'twitch', 'email-password'],
      // Google and Twitch often use different emails: a signed-in player may
      // still attach both to one account from the profile page.
      allowDifferentEmails: true,
    },
  },
  verification: { modelName: 'verifications' },
  advanced: {
    // The portal and other games run on other ports of localhost during development
    // and share its cookies, so each site uses its own cookie names.
    cookiePrefix: 'uno',
  },
  emailAndPassword: {
    enabled: true,
    // New players sign up once on web.if.ua (shared account); old email accounts can still sign in.
    // E2E_LOCAL_AUTH=on is only for the automated tests, which run without the portal.
    disableSignUp: process.env.E2E_LOCAL_AUTH !== 'on',
    requireEmailVerification: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    password: {
      // Argon2id, as the spec asks.
      hash: (password) => hash(password),
      verify: ({ hash: stored, password }) => verify(stored, password),
    },
    sendResetPassword: async ({ user, url }) => {
      void sendMail(actionMail(user.email, 'reset', url)).catch(logMailError);
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24,
    sendVerificationEmail: async ({ user, url }) => {
      void sendMail(actionMail(user.email, 'verify', url)).catch(logMailError);
    },
  },
  socialProviders: {
    // Only for accounts made here before the shared sign-in, and for linking Twitch
    // (chat invites): new players come through web.if.ua.
    ...(providers.google && { google: { ...providers.google, disableSignUp: true } }),
    ...(providers.twitch && { twitch: { ...providers.twitch, disableSignUp: true } }),
  },
  databaseHooks: {
    account: {
      create: {
        // First sign-in with web.if.ua: the link now exists, so apply the shared role and nickname.
        after: async (account) => {
          if (account.providerId === SSO_PROVIDER) await applyPendingSso(account.accountId).catch((e) => console.error(e));
        },
      },
    },
    user: {
      create: {
        before: async (user) => {
          const given = typeof user.nickname === 'string' ? normalizeNickname(user.nickname) : '';
          let nickname: string;
          if (given && !validateNickname(given) && !(await hasBannedWord(given)) && !(await nicknameTaken(given))) {
            // The nickname of the shared web.if.ua account (already checked there).
            nickname = given;
          } else if (given) {
            // Taken here by an older account: a free variant of it.
            nickname = await generateNickname(given);
          } else {
            nickname = await generateNickname(user.name || user.email.split('@')[0] || 'player');
          }
          return { data: { ...user, nickname, name: nickname, role: 'user' } };
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          const rows = await db
            .select({ banned: schema.users.banned })
            .from(schema.users)
            .where(eq(schema.users.id, session.userId))
            .limit(1);
          if (rows[0]?.banned) throw new APIError('FORBIDDEN', { message: 'BANNED', code: 'BANNED' });
          const admins = adminEmails();
          if (admins.length) {
            const [u] = await db
              .select({ email: schema.users.email, role: schema.users.role })
              .from(schema.users)
              .where(eq(schema.users.id, session.userId));
            if (u && u.role !== 'admin' && admins.includes(u.email.toLowerCase())) {
              await db.update(schema.users).set({ role: 'admin' }).where(eq(schema.users.id, session.userId));
            }
          }
          return { data: session };
        },
      },
    },
  },
  rateLimit: {
    // AUTH_RATE_LIMIT=off only for automated tests, which sign up many users from one address.
    enabled: process.env.AUTH_RATE_LIMIT !== 'off',
    window: 60,
    max: 100,
    customRules: {
      '/sign-in/email': { window: 60, max: 10 },
      '/sign-up/email': { window: 60, max: 5 },
      '/request-password-reset': { window: 60, max: 3 },
      '/send-verification-email': { window: 60, max: 3 },
    },
  },
  plugins: [genericOAuth({ config: [ssoProviderConfig()] }), nextCookies()],
  });
}

type Auth = ReturnType<typeof buildAuth>;
const cached = globalThis as unknown as { unoAuth?: { version: number; auth: Auth } };

/** The auth instance; rebuilt when sign-in settings change in the admin panel. */
export async function getAuth(): Promise<Auth> {
  const version = settingsVersion();
  if (cached.unoAuth && cached.unoAuth.version === version) return cached.unoAuth.auth;
  const auth = buildAuth(await getProviders());
  cached.unoAuth = { version, auth };
  return auth;
}

export type Session = Auth['$Infer']['Session'];
