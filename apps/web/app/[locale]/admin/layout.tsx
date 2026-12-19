import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { getLocale, getMessages } from '@/lib/i18n';
import { requireStaff } from '@/lib/server/admin';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  const staff = await requireStaff(locale);
  const a = m.admin;
  const base = `/${locale}/admin`;
  const links: [string, string, boolean][] = [
    [base, a.nav.dashboard, true],
    [`${base}/users`, a.nav.users, true],
    [`${base}/games`, a.nav.games, true],
    [`${base}/chat`, a.nav.chat, true],
    [`${base}/settings`, a.nav.settings, staff.role === 'admin'],
    [`${base}/system`, a.nav.system, staff.role === 'admin'],
    [`${base}/seo`, a.nav.seo, staff.role === 'admin'],
    [`${base}/translations`, a.nav.translations, staff.role === 'admin'],
    [`${base}/logs`, a.nav.logs, staff.role === 'admin'],
  ];
  return (
    <div className="admin">
      <aside className="admin-nav">
        <h2>{a.title}</h2>
        <p className="muted small">
          {staff.nickname} · {a.roles[staff.role]}
        </p>
        <nav>
          {links
            .filter(([, , show]) => show)
            .map(([href, label]) => (
              <Link key={href} href={href}>
                {label}
              </Link>
            ))}
        </nav>
      </aside>
      <section className="admin-main">{children}</section>
    </div>
  );
}
