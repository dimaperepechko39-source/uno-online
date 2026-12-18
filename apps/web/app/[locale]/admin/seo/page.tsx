import Link from 'next/link';
import { AnalyticsForm, SeoForm } from '@/components/admin/SeoForms';
import { format, getLocale, getMessages, isLocale, LOCALES } from '@/lib/i18n';
import { PUBLIC_PAGES, type PageKey } from '@/lib/seo';
import { requireStaff } from '@/lib/server/admin';
import { BASE_URL } from '@/lib/server/env';
import { getSeoSettings, getSystemSettings } from '@/lib/server/settings';

/** Default title/description/H1 of each public page, as the page itself would use them. */
function pageDefaults(key: PageKey, lang: 'uk' | 'en', projectName: string) {
  const m = getMessages(lang);
  const own: Record<PageKey, [string, string]> = {
    home: [m.meta.title, m.meta.description],
    about: [m.pages.about.title, m.pages.about.description],
    rules: [m.rules.title, m.pages.descriptions.rules],
    howToPlay: [m.pages.howToPlay.title, m.pages.howToPlay.description],
    faq: [m.pages.faq.title, m.pages.faq.description],
    cards: [m.cards.title, m.pages.descriptions.cards],
    contacts: [m.pages.contacts.title, m.pages.contacts.description],
    privacy: [m.pages.privacy.title, m.pages.privacy.description],
    terms: [m.pages.terms.title, m.pages.terms.description],
    register: [m.auth.registerTitle, m.pages.descriptions.register],
    demo: [m.nav.demo, m.pages.descriptions.demo],
    rating: [m.leaderboard.title, m.pages.descriptions.rating],
  };
  const [title, description] = own[key];
  return {
    title: key === 'home' ? title.replace('UNO Online', projectName) : `${title} · ${projectName}`,
    description,
    h1: key === 'home' ? 'UNO Online' : title,
  };
}

export default async function AdminSeo({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ page?: string; lang?: string }>;
}) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  await requireStaff(locale, true);
  const t = m.admin.seo;
  const sp = await searchParams;
  const page = PUBLIC_PAGES.find((p) => p.key === sp.page) ?? PUBLIC_PAGES[0];
  const lang = sp.lang && isLocale(sp.lang) ? sp.lang : locale;
  const [seo, system] = await Promise.all([getSeoSettings(), getSystemSettings()]);
  const d = pageDefaults(page.key, lang, system.projectName);
  const pageUrl = `${BASE_URL}/${lang}${page.path}`;
  const href = (p: string, l: string) => `?${new URLSearchParams({ page: p, lang: l })}`;
  return (
    <>
      <h1>{m.admin.nav.seo}</h1>
      <p className="small muted">
        {format(t.links, { sitemap: `${BASE_URL}/sitemap.xml`, robots: `${BASE_URL}/robots.txt` })}
      </p>
      <div className="row tabs">
        <strong>{t.page}:</strong>
        {PUBLIC_PAGES.map((p) => (
          <Link key={p.key} href={href(p.key, lang)} className={p.key === page.key ? 'tab active' : 'tab'}>
            {t.pages[p.key]}
          </Link>
        ))}
      </div>
      <div className="row tabs">
        <strong>{t.language}:</strong>
        {LOCALES.map((l) => (
          <Link key={l} href={href(page.key, l)} className={l === lang ? 'tab active' : 'tab'}>
            {l.toUpperCase()}
          </Link>
        ))}
        <a href={pageUrl} target="_blank" rel="noreferrer" className="small">
          {t.open} ↗
        </a>
      </div>
      <SeoForm
        m={m}
        pageKey={page.key}
        locale={lang}
        values={seo[page.key]?.[lang] ?? {}}
        defaults={{ ...d, canonical: pageUrl, ogImage: `${BASE_URL}/og.png`, index: page.index }}
      />
      <AnalyticsForm m={m} settings={system} />
    </>
  );
}
