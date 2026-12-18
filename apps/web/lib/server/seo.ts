import type { Metadata } from 'next';
import { LOCALES, getMessages, type Locale } from '@/lib/i18n';
import { publicPage, type PageKey } from '@/lib/seo';
import { BASE_URL } from './env';
import { getSiteSettings } from './site';
import { getSeoSettings, type SeoEntry } from './settings';

/** Admin overrides for one page in one language (empty strings = not set). */
export async function pageSeo(key: PageKey, locale: Locale): Promise<Partial<SeoEntry>> {
  const all = await getSeoSettings();
  const own = all[key]?.[locale] ?? {};
  return Object.fromEntries(Object.entries(own).filter(([, v]) => v !== '' && v !== undefined)) as Partial<SeoEntry>;
}

export function absoluteUrl(path: string): string {
  return /^https?:\/\//.test(path) ? path : `${BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

/** Whether the page should be indexed, taking the admin setting into account. */
export async function pageIndexed(key: PageKey, locale: Locale): Promise<boolean> {
  const seo = await pageSeo(key, locale);
  return seo.robots ? seo.robots === 'index' : publicPage(key).index;
}

/**
 * Full metadata for a public page: title, description, canonical, hreflang, robots,
 * Open Graph and Twitter card. `fallback` comes from the page's own text.
 */
export async function pageMetadata(
  key: PageKey,
  locale: Locale,
  fallback: { title: string; description: string },
): Promise<Metadata> {
  const [{ system }, seo] = await Promise.all([getSiteSettings(), pageSeo(key, locale)]);
  const m = getMessages(locale);
  const page = publicPage(key);
  const name = system.projectName;
  const title = seo.title ?? (key === 'home' ? m.meta.title.replace('UNO Online', name) : fallback.title.includes(name) ? fallback.title : `${fallback.title} · ${name}`);
  const description = seo.description ?? fallback.description;
  const url = seo.canonical ? absoluteUrl(seo.canonical) : `${BASE_URL}/${locale}${page.path}`;
  const index = seo.robots ? seo.robots === 'index' : page.index;
  const image = absoluteUrl(seo.ogImage ?? '/og.png');
  const languages: Record<string, string> = Object.fromEntries(LOCALES.map((l) => [l, `${BASE_URL}/${l}${page.path}`]));
  languages['x-default'] = `${BASE_URL}/uk${page.path}`;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url, languages },
    robots: index ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: {
      type: 'website',
      siteName: name,
      locale: locale === 'uk' ? 'uk_UA' : 'en_US',
      alternateLocale: LOCALES.filter((l) => l !== locale).map((l) => (l === 'uk' ? 'uk_UA' : 'en_US')),
      url,
      title: seo.ogTitle ?? title,
      description: seo.ogDescription ?? description,
      images: [{ url: image, width: 1200, height: 630, alt: name }],
    },
    twitter: {
      card: 'summary_large_image',
      title: seo.ogTitle ?? title,
      description: seo.ogDescription ?? description,
      images: [image],
    },
  };
}
