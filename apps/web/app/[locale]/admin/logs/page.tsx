import Link from 'next/link';
import { getLocale, getMessages } from '@/lib/i18n';
import { requireStaff } from '@/lib/server/admin';
import { auditLog } from '@/lib/server/adminData';

export default async function AdminLogs({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  await requireStaff(locale, true);
  const t = m.admin.logs;
  const rows = await auditLog(200);
  const fmt = new Intl.DateTimeFormat(locale === 'uk' ? 'uk-UA' : 'en-GB', { dateStyle: 'short', timeStyle: 'medium' });
  return (
    <>
      <h1>{m.admin.nav.logs}</h1>
      {rows.length === 0 ? (
        <p className="muted">{t.none}</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t.when}</th>
              <th>{t.who}</th>
              <th>{t.action}</th>
              <th>{t.target}</th>
              <th>{t.details}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{fmt.format(r.createdAt)}</td>
                <td>{r.admin ?? '—'}</td>
                <td>
                  <code>{r.action}</code>
                </td>
                <td>
                  {r.targetType === 'user' && r.targetId ? (
                    <Link href={`/${locale}/admin/users/${r.targetId}`}>{m.admin.nav.users}</Link>
                  ) : r.targetId ? (
                    <code>{r.targetId}</code>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="small">{r.details ? JSON.stringify(r.details) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
