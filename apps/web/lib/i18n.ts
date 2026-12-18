import { notFound } from 'next/navigation';
import en from '@/messages/en';
import uk from '@/messages/uk';

export const LOCALES = ['uk', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'uk';

export type Messages = typeof uk;

const dictionaries: Record<Locale, Messages> = { uk, en };

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

/** Resolves the locale from a route param, or shows 404 for an unknown one. */
export function getLocale(value: string): Locale {
  if (!isLocale(value)) notFound();
  return value;
}

type Overrides = { data: Record<string, Record<string, string>>; version: number };
const merged = new Map<Locale, { version: number; messages: Messages }>();

/**
 * Messages for a locale. On the server, texts edited in the admin panel (loaded into
 * globalThis.unoTranslations at startup) replace the built-in ones.
 */
export function getMessages(locale: Locale): Messages {
  const base = dictionaries[locale];
  const overrides = (globalThis as unknown as { unoTranslations?: Overrides }).unoTranslations;
  const own = overrides?.data[locale];
  if (!overrides || !own || Object.keys(own).length === 0) return base;
  const hit = merged.get(locale);
  if (hit && hit.version === overrides.version) return hit.messages;
  const messages = applyOverrides(base, own);
  merged.set(locale, { version: overrides.version, messages });
  return messages;
}

/** The built-in messages, ignoring admin edits (for the translations editor). */
export function getBuiltInMessages(locale: Locale): Messages {
  return dictionaries[locale];
}

function applyOverrides<T>(base: T, own: Record<string, string>): T {
  const copy = structuredClone(base) as Record<string, unknown>;
  for (const [path, text] of Object.entries(own)) {
    const parts = path.split('.');
    let node: Record<string, unknown> | undefined = copy;
    for (const part of parts.slice(0, -1)) {
      const next: unknown = node?.[part];
      node = next && typeof next === 'object' ? (next as Record<string, unknown>) : undefined;
    }
    const last = parts.at(-1)!;
    // Only replace texts that exist in the built-in messages.
    if (node && typeof node[last] === 'string') node[last] = text;
  }
  return copy as T;
}

/** Every text in the messages as "dot.path" -> text (array items use their index). */
export function flattenMessages(value: unknown, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  if (typeof value === 'string') out[prefix] = value;
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) flattenMessages(v, prefix ? `${prefix}.${k}` : k, out);
  }
  return out;
}

/** Replaces {name} placeholders. */
export function format(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`));
}
