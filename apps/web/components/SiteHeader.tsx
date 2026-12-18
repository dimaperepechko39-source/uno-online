import Link from 'next/link';
import { LanguageSwitcher } from './LanguageSwitcher';
import type { Locale, Messages } from '@/lib/i18n';

export function SiteHeader({ locale, m }: { locale: Locale; m: Messages }) {
  return (
    <header className="site-header">
      <Link href={`/${locale}`} className="logo" aria-label={m.nav.home}>
        <span className="logo-uno">UNO</span> <span className="logo-online">Online</span>
      </Link>
      <nav className="site-nav">
        <Link href={`/${locale}/demo`}>{m.nav.demo}</Link>
        <Link href={`/${locale}/rules`}>{m.nav.rules}</Link>
        <Link href={`/${locale}/cards`}>{m.nav.cards}</Link>
        <LanguageSwitcher locale={locale} label={m.nav.language} />
      </nav>
    </header>
  );
}
