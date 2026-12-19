import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** Folder for local data: the embedded database, avatars, the dev secret. */
export const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR ?? path.join(process.cwd(), 'data'));

export function dataPath(...parts: string[]): string {
  const p = path.join(/*turbopackIgnore: true*/ DATA_DIR, ...parts);
  mkdirSync(path.dirname(p), { recursive: true });
  return p;
}

/** The games catalogue this site belongs to. */
export const PORTAL_URL = (process.env.PORTAL_URL ?? 'https://web.if.ua').replace(/\/$/, '');

export const BASE_URL = (process.env.BETTER_AUTH_URL ?? 'http://localhost:3000').replace(/\/$/, '');

/**
 * Secret for signing sessions. On a server set BETTER_AUTH_SECRET;
 * otherwise one is generated once and kept in data/auth-secret.
 */
export function authSecret(): string {
  if (process.env.BETTER_AUTH_SECRET) return process.env.BETTER_AUTH_SECRET;
  const file = dataPath('auth-secret');
  if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString('hex'));
  return readFileSync(file, 'utf8').trim();
}


/**
 * Shared sign-in for all games ("sign in with web.if.ua").
 * SSO_URL: the accounts site people see; SSO_INTERNAL_URL: how this server reaches it
 * (e.g. http://127.0.0.1:3200 on the same VPS); SSO_CLIENT_ID / SSO_CLIENT_SECRET: this game's
 * entry in the portal's SSO_CLIENTS. Locally the defaults match the portal on localhost:3200.
 */
export const SSO_URL = (process.env.SSO_URL ?? (process.env.NODE_ENV === 'production' ? 'https://web.if.ua' : 'http://localhost:3200')).replace(/\/$/, '');
export const SSO_INTERNAL_URL = (process.env.SSO_INTERNAL_URL ?? SSO_URL).replace(/\/$/, '');
export const SSO_CLIENT_ID = process.env.SSO_CLIENT_ID ?? 'uno';
export const SSO_CLIENT_SECRET = process.env.SSO_CLIENT_SECRET ?? (process.env.NODE_ENV === 'production' ? '' : 'dev-uno-secret');

/** The account page on the portal, in the given language. */
export function ssoAccountUrl(locale: string): string {
  return `${SSO_URL}${locale === 'en' ? '/en' : ''}/account`;
}
