'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LOCALES, type Locale } from '@/lib/i18n';

export function LanguageSwitcher({ locale, label }: { locale: Locale; label: string }) {
  const pathname = usePathname() ?? `/${locale}`;
  const rest = pathname.replace(/^\/[^/]+/, '');
  return (
    <span className="lang-switch" aria-label={label}>
      {LOCALES.map((l) => (
        <Link key={l} href={`/${l}${rest}`} className={l === locale ? 'active' : undefined} hrefLang={l}>
          {l.toUpperCase()}
        </Link>
      ))}
    </span>
  );
}
