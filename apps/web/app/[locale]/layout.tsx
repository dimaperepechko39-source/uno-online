import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SiteHeader } from '@/components/SiteHeader';
import { LOCALES, getLocale, getMessages } from '@/lib/i18n';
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
    title: m.meta.title.replace('UNO Online', system.projectName),
    icons: system.faviconUrl ? { icon: system.faviconUrl } : undefined,
    description: m.meta.description,
    alternates: { languages: Object.fromEntries(LOCALES.map((l) => [l, `/${l}`])) },
  };
}

export default async function LocaleLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  const { system, game } = await getSiteSettings();
  const announcement = system.announcement[locale].trim();
  const maintenance = game.maintenance ? system.maintenanceMessage[locale].trim() || m.maintenance.title : '';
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
          {system.projectName} · {m.footer.disclaimer}
        </footer>
      </body>
    </html>
  );
}
