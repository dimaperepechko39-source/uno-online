import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { headers } from 'next/headers';
import { Analytics } from '@/components/Analytics';
import { SiteHeader } from '@/components/SiteHeader';
import { SsoSync } from '@/components/auth/SsoSync';
import { getSession } from '@/lib/server/session';
import { usesSso } from '@/lib/server/sso';
import { LOCALES, getLocale, getMessages } from '@/lib/i18n';
import { BASE_URL, PORTAL_URL } from '@/lib/server/env';
import { getSiteSettings } from '@/lib/server/site';
import '../globals.css';

export const dynamicParams = false;

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  const { system } = await getSiteSettings();
  return {
    metadataBase: new URL(BASE_URL),
    title: m.meta.title.replace('UNO Online', system.projectName),
    description: m.meta.description,
    icons: system.faviconUrl ? { icon: system.faviconUrl } : undefined,
    verification: system.gscVerification ? { google: system.gscVerification } : undefined,
  };
}

export default async function LocaleLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  const { system, game } = await getSiteSettings();
  const session = await getSession();
  const viaSso = session ? await usesSso(session.user.id) : false;
  const announcement = system.announcement[locale].trim();
  const maintenance = game.maintenance ? system.maintenanceMessage[locale].trim() || m.maintenance.title : '';
  // Opened inside the shared admin on web.if.ua: only the page, no site header or footer.
  if ((await headers()).get('sec-fetch-dest') === 'iframe') {
    return (
      <html lang={locale}>
        <body className="embedded">
          <main>{children}</main>
          <SsoSync signedIn={Boolean(session)} viaSso={viaSso} />
        </body>
      </html>
    );
  }
  return (
    <html lang={locale}>
      <body className={game.animationsEnabled ? undefined : 'no-anim'}>
        <SiteHeader locale={locale} m={m} projectName={system.projectName} logoUrl={system.logoUrl} />
        {maintenance && (
          <div className="site-banner maintenance" role="status">
            <strong>{m.maintenance.title}.</strong> {maintenance !== m.maintenance.title && maintenance}
          </div>
        )}
        {announcement && (
          <div className="site-banner" role="status">
            {announcement}
          </div>
        )}
        <main>{children}</main>
        <footer className="site-footer">
          <nav className="footer-links">
            {(['about', 'howToPlay', 'faq', 'contacts', 'privacy', 'terms'] as const).map((k) => (
              <Link key={k} href={`/${locale}/${k === 'howToPlay' ? 'how-to-play' : k}`}>
                {m.footerLinks[k]}
              </Link>
            ))}
          </nav>
          {system.projectName} · {m.footer.disclaimer} · {m.nav.moreGames}{' '}
          <a href={`${PORTAL_URL}/?ref=uno`}>{PORTAL_URL.replace(/^https?:\/\//, '')}</a>
        </footer>
        <SsoSync signedIn={Boolean(session)} viaSso={viaSso} />
        <Analytics ga4Id={system.ga4Id} gtmId={system.gtmId} locale={locale} t={m.consent} />
      </body>
    </html>
  );
}
