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

