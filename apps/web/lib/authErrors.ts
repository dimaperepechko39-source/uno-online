import type { Messages } from './i18n';

type AuthErrors = Messages['auth']['errors'];

/** Turns a better-auth error (or our own code) into a message for the person. */
export function authErrorText(error: { code?: string; message?: string; status?: number } | null | undefined, t: AuthErrors): string {
  if (!error) return t.generic;
  if (error.status === 429) return t.TOO_MANY_REQUESTS;
  const keys = Object.keys(t) as (keyof AuthErrors)[];
  for (const candidate of [error.code, error.message]) {
    if (!candidate) continue;
    const exact = keys.find((k) => k === candidate);
    if (exact) return t[exact];
    // e.g. USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL
    const prefix = keys.find((k) => k !== 'generic' && candidate.startsWith(k));
    if (prefix) return t[prefix];
  }
  return t.generic;
}
