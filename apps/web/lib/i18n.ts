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

export function getMessages(locale: Locale): Messages {
  return dictionaries[locale];
}

/** Replaces {name} placeholders. */
export function format(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`));
}
