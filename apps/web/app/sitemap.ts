import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { LOCALES } from '@/lib/i18n';
import { PUBLIC_PAGES } from '@/lib/seo';
import { BASE_URL } from '@/lib/server/env';
import { getSeoSettings } from '@/lib/server/settings';

/** sitemap.xml: indexable public pages in every language, with hreflang alternates. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const seo = await getSeoSettings();
  const entries: MetadataRoute.Sitemap = [];
  for (const page of PUBLIC_PAGES) {
    const languages = Object.fromEntries(LOCALES.map((l) => [l, `${BASE_URL}/${l}${page.path}`]));
    for (const locale of LOCALES) {
      const own = seo[page.key]?.[locale] ?? {};
      const indexed = own.robots ? own.robots === 'index' : page.index;
      const listed = own.sitemap ? own.sitemap === 'yes' : indexed;
      if (!indexed || !listed) continue;
      entries.push({
        url: `${BASE_URL}/${locale}${page.path}`,
        changeFrequency: page.key === 'home' ? 'weekly' : 'monthly',
        priority: page.key === 'home' ? 1 : 0.7,
        alternates: { languages },
      });
    }
  }
  return entries;
}
