/** Nickname rules shared by the forms and the server. */
export const NICKNAME_MIN = 3;
export const NICKNAME_MAX = 20;
export const NICKNAME_RE = /^[\p{L}\p{N}_.-]+$/u;

export function normalizeNickname(raw: string): string {
  return raw.trim().replace(/\s+/g, '_');
}

export type NicknameError = 'NICKNAME_LENGTH' | 'NICKNAME_CHARS';

export function validateNickname(nickname: string): NicknameError | null {
  const len = [...nickname].length;
  if (len < NICKNAME_MIN || len > NICKNAME_MAX) return 'NICKNAME_LENGTH';
  if (!NICKNAME_RE.test(nickname)) return 'NICKNAME_CHARS';
  return null;
}
