import Link from 'next/link';
import { Avatar } from '@/components/Avatar';
import { getLocale, getMessages } from '@/lib/i18n';
import { searchUsers } from '@/lib/server/adminData';

export default async function AdminUsers({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  const u = m.admin.users;
  const { q = '', page: rawPage = '0' } = await searchParams;
  const page = Math.max(0, Number(rawPage) || 0);
  const { rows, hasMore } = await searchUsers(q, page);
  const fmt = new Intl.DateTimeFormat(locale === 'uk' ? 'uk-UA' : 'en-GB', { dateStyle: 'short' });
  const href = (p: number) => `?${new URLSearchParams({ q, page: String(p) })}`;
  return (
    <>
      <h1>{m.admin.nav.users}</h1>
      <form className="row admin-search">
        <input name="q" defaultValue={q} placeholder={u.search} />
        <button className="btn btn-small">{u.find}</button>
      </form>
      {rows.length === 0 ? (
        <p className="muted">{u.none}</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th />
              <th>{u.nickname}</th>
              <th>{u.email}</th>
              <th>{u.role}</th>
              <th>{u.status}</th>
              <th>{u.registered}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <Avatar src={r.image} name={r.nickname} size={28} />
                </td>
                <td>{r.nickname}</td>
                <td>{r.email}</td>
                <td>{m.admin.roles[r.role as 'user'] ?? r.role}</td>
                <td className={r.banned ? 'loss' : undefined}>{r.banned ? u.banned : u.active}</td>
                <td>{fmt.format(r.createdAt)}</td>
                <td>
                  <Link className="btn btn-small" href={`/${locale}/admin/users/${r.id}`}>
                    {u.open}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="row">
        {page > 0 && (
          <Link className="btn btn-small" href={href(page - 1)}>
            {u.prev}
          </Link>
        )}
        {hasMore && (
          <Link className="btn btn-small" href={href(page + 1)}>
            {u.next}
          </Link>
        )}
      </div>
    </>
  );
}
