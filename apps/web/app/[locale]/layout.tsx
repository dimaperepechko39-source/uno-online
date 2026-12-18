import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SiteHeader } from '@/components/SiteHeader';
import { LOCALES, getLocale, getMessages } from '@/lib/i18n';
import '../globals.css';

export const dynamicParams = false;

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  return {
    title: m.meta.title,
    description: m.meta.description,
    alternates: { languages: Object.fromEntries(LOCALES.map((l) => [l, `/${l}`])) },
  };
}

export default async function LocaleLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  return (
    <html lang={locale}>
      <body>
        <SiteHeader locale={locale} m={m} />
        <main>{children}</main>
        <footer className="site-footer">
          UNO Online · {m.footer.disclaimer}
        </footer>
      </body>
    </html>
  );
}
