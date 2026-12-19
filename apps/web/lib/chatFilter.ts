import { DEFAULT_ALLOWED_WORDS, DEFAULT_BANNED_WORDS } from './bannedWords';

/**
 * Bad-word filter for the chat. Pure functions, no I/O.
 *
 * List format (one entry per line, or separated by commas):
 *   хуй      a root: any word containing it matches (нахуй, хуйня…)
 *   =бля     whole word only (so «употребляти» stays untouched)
 * The allow list holds ordinary words that contain a root: a word containing an allow entry
 * is never hidden (хачапур keeps «хачапурі» visible in every form).
 *
 * Text and list are compared after normalising: lower case, Latin look-alikes and digits
 * turned into Cyrillic (x→х, 0→о, 3→з…), і/ї/ы→и, є/э/ё→е, ґ→г, repeated letters
 * collapsed (хууууй→хуй), and anything that is not a letter dropped (х.у.й→хуй).
 */

export type ChatFilterMode = 'mask' | 'block';

export interface ChatFilterSettings {
  words: string[];
  allow: string[];
  mode: ChatFilterMode;
}

export const DEFAULT_CHAT_FILTER: ChatFilterSettings = { words: DEFAULT_BANNED_WORDS, allow: DEFAULT_ALLOWED_WORDS, mode: 'mask' };

const LOOKALIKE: Record<string, string> = {
  a: 'а', b: 'б', c: 'с', e: 'е', h: 'н', i: 'и', k: 'к', m: 'м', o: 'о', p: 'р', t: 'т', x: 'х', y: 'у',
  u: 'и', n: 'н', g: 'г', r: 'р', d: 'д', l: 'л', s: 'с', f: 'ф', z: 'з', v: 'в', '0': 'о', '3': 'з', '4': 'ч', '6': 'б', '@': 'а', '$': 'с',
  і: 'и', ї: 'и', ы: 'и', й: 'и', є: 'е', э: 'е', ё: 'е', ґ: 'г', ъ: 'ь',
};

export function normalizeWord(word: string): string {
  let out = '';
  for (const raw of word.toLowerCase()) {
    const ch = LOOKALIKE[raw] ?? raw;
    if (!/\p{L}/u.test(ch)) continue;
    if (out.endsWith(ch)) continue;
    out += ch;
  }
  return out;
}

/** Splits an admin textarea into clean entries (lines or commas), without duplicates. */
export function parseWordList(text: string): string[] {
  const seen = new Set<string>();
  for (const part of text.split(/[\n,;]+/)) {
    const w = part.trim().toLowerCase();
    if (w && w !== '=') seen.add(w);
  }
  return [...seen];
}

export interface CompiledFilter {
  roots: string[];
  exact: Set<string>;
  allow: string[];
  mode: ChatFilterMode;
}

export function compileFilter(s: ChatFilterSettings): CompiledFilter {
  const roots: string[] = [];
  const exact = new Set<string>();
  for (const entry of s.words) {
    const whole = entry.startsWith('=');
    const n = normalizeWord(whole ? entry.slice(1) : entry);
    if (!n) continue;
    if (whole) exact.add(n);
    else roots.push(n);
  }
  return { roots, exact, allow: s.allow.map(normalizeWord).filter(Boolean), mode: s.mode };
}

function isBad(token: string, f: CompiledFilter): boolean {
  const n = normalizeWord(token);
  if (!n || f.allow.some((a) => n.includes(a))) return false;
  return f.exact.has(n) || f.roots.some((r) => n.includes(r));
}

/** Replaces the letters of each bad word with asterisks; `found` counts the words. */
export function censor(text: string, f: CompiledFilter): { text: string; found: number } {
  if (!f.roots.length && !f.exact.size) return { text, found: 0 };
  let found = 0;
  const out = text.replace(/\S+/g, (token) => {
    if (!isBad(token, f)) return token;
    found++;
    // Letters become asterisks; punctuation around the word stays (дебіл, → *****,).
    return token.replace(/[\p{L}\p{N}@$]/gu, '*');
  });
  return { text: out, found };
}
