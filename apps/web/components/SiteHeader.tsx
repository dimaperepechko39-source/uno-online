import Link from 'next/link';
import { Avatar } from './Avatar';
import { LanguageSwitcher } from './LanguageSwitcher';
import { LogoutButton } from './auth/LogoutButton';
import type { Locale, Messages } from '@/lib/i18n';
import { getSession } from '@/lib/server/session';

export async function SiteHeader({ locale, m }: { locale: Locale; m: Messages }) {
  const session = await getSession();
  const user = session?.user as { nickname?: string; name: string; image?: string | null } | undefined;
  return (
    <header className="site-header">
      <Link href={`/${locale}`} className="logo" aria-label={m.nav.home}>
        <span className="logo-uno">UNO</span> <span className="logo-online">Online</span>
      </Link>
      <nav className="site-nav">
        <Link href={`/${locale}/demo`}>{m.nav.demo}</Link>
        <Link href={`/${locale}/rules`}>{m.nav.rules}</Link>
        <Link href={`/${locale}/cards`}>{m.nav.cards}</Link>
        {user ? (
          <span className="user-menu">
            <Link href={`/${locale}/profile`} className="user-link">
              <Avatar src={user.image} name={user.nickname ?? user.name} size={30} />
              <span>{user.nickname ?? user.name}</span>
            </Link>
            <LogoutButton locale={locale} label={m.auth.logout} />
          </span>
        ) : (
          <>
            <Link href={`/${locale}/login`}>{m.auth.login}</Link>
            <Link href={`/${locale}/register`} className="btn btn-small btn-primary">
              {m.auth.register}
            </Link>
          </>
        )}
        <LanguageSwitcher locale={locale} label={m.nav.language} />
      </nav>
    </header>
  );
}
