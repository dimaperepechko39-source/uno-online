import Link from 'next/link';
import { Avatar } from './Avatar';
import { LanguageSwitcher } from './LanguageSwitcher';
import { LogoutButton } from './auth/LogoutButton';
import type { Locale, Messages } from '@/lib/i18n';
import { isStaff } from '@/lib/server/admin';
import { getSession } from '@/lib/server/session';

export async function SiteHeader({
  locale,
  m,
  projectName,
  logoUrl,
}: {
  locale: Locale;
  m: Messages;
  projectName: string;
  logoUrl: string | null;
}) {
  const session = await getSession();
  const user = session?.user as { nickname?: string; name: string; image?: string | null; role?: string } | undefined;
  return (
    <header className="site-header">
      <Link href={`/${locale}`} className="logo" aria-label={m.nav.home}>
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt={projectName} className="logo-img" />
        ) : projectName === 'UNO Online' ? (
          <>
            <span className="logo-uno">UNO</span> <span className="logo-online">Online</span>
          </>
        ) : (
          <span>{projectName}</span>
        )}
      </Link>
      <nav className="site-nav">
        <Link href={`/${locale}/demo`}>{m.nav.demo}</Link>
        <Link href={`/${locale}/rules`}>{m.nav.rules}</Link>
        <Link href={`/${locale}/cards`}>{m.nav.cards}</Link>
        {user ? (
          <span className="user-menu">
            {isStaff(user.role) && <Link href={`/${locale}/admin`}>{m.admin.title}</Link>}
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
