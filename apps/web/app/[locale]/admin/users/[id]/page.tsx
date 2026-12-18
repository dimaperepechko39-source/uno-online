import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Avatar } from '@/components/Avatar';
import { ConfirmButton } from '@/components/admin/ConfirmButton';
import { getLocale, getMessages } from '@/lib/i18n';
import { requireStaff, ROLES } from '@/lib/server/admin';
import { matchHistory, userDetail } from '@/lib/server/adminData';
import { deleteUser, setBanned, setRole } from '../../actions';

export default async function AdminUser({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const p = await params;
  const locale = getLocale(p.locale);
  const m = getMessages(locale);
  const u = m.admin.users;
  const g = m.admin.games;
  const staff = await requireStaff(locale);
  const detail = await userDetail(p.id);
  if (!detail) notFound();
  const { user, providers, sessions, logs } = detail;
  const games = await matchHistory(20, user.id);
  const fmt = new Intl.DateTimeFormat(locale === 'uk' ? 'uk-UA' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' });
  const self = user.id === staff.id;
  const deleted = user.email.endsWith('@deleted.invalid');
  const canBan = !self && !deleted && (staff.role === 'admin' || user.role === 'user');
  const isAdmin = staff.role === 'admin';
  return (
    <>
      <Link href={`/${locale}/admin/users`} className="muted small">
        {u.back}
      </Link>
      <div className="panel admin-user">
        <Avatar src={user.image} name={user.nickname} size={64} />
        <div>
          <h1>{user.nickname}</h1>
          <p>
            {user.email} · <span className="muted">{user.emailVerified ? u.verified : u.notVerified}</span>
          </p>
          <p>
            {u.role}: <strong>{m.admin.roles[user.role as 'user'] ?? user.role}</strong> · {u.status}:{' '}
            <strong className={user.banned ? 'loss' : undefined}>{user.banned ? u.banned : u.active}</strong>
          </p>
          <p className="muted small">
            {u.registered}: {fmt.format(user.createdAt)} · {u.providers}: {providers.join(', ') || '—'}
          </p>
        </div>
      </div>
      {deleted && <p className="notice">{u.deleted}</p>}
      {self && <p className="hint">{u.self}</p>}
      {!deleted && (
        <div className="row admin-actions">
          {canBan && (
            <ConfirmButton
              action={setBanned.bind(null, user.id, !user.banned)}
              label={user.banned ? u.unban : u.ban}
              className={user.banned ? 'btn btn-small' : 'btn btn-small btn-danger'}
            />
          )}
          {isAdmin && !self && (
            <form action={setRole.bind(null, user.id)} className="row">
              <select name="role" defaultValue={user.role} aria-label={u.role}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {m.admin.roles[r]}
                  </option>
                ))}
              </select>
              <button className="btn btn-small">{u.setRole}</button>
            </form>
          )}
          {isAdmin && !self && (
            <ConfirmButton action={deleteUser.bind(null, user.id)} confirm={u.deleteConfirm} label={u.delete} className="btn btn-small btn-danger" />
          )}
        </div>
      )}

      <h2>{u.games}</h2>
      {games.length === 0 ? (
        <p className="muted">{g.noHistory}</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th>{g.started}</th>
              <th>{g.room}</th>
              <th>{g.players}</th>
              <th>{g.result}</th>
            </tr>
          </thead>
          <tbody>
            {games.map((x) => (
              <tr key={x.id}>
                <td>{fmt.format(x.startedAt)}</td>
                <td>{x.room ?? '—'}</td>
                <td>{x.players.map((pl) => pl.nickname).join(', ')}</td>
                <td>{x.status === 'finished' ? `${g.winner}: ${x.winner ?? '—'}` : x.status === 'aborted' ? g.aborted : g.active}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {isAdmin && (
        <>
          <h2>{u.sessions}</h2>
          <table className="admin-table">
            <thead>
              <tr>
                <th>{u.when}</th>
                <th>{u.ip}</th>
                <th>{u.device}</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s, i) => (
                <tr key={i}>
                  <td>{fmt.format(s.updatedAt)}</td>
                  <td>{s.ipAddress || '—'}</td>
                  <td className="small ellipsis">{s.userAgent || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h2>{u.activity}</h2>
      {logs.length === 0 ? (
        <p className="muted">{m.admin.logs.none}</p>
      ) : (
        <table className="admin-table">
          <tbody>
            {logs.map((l, i) => (
              <tr key={i}>
                <td>{fmt.format(l.createdAt)}</td>
                <td>{l.admin ?? '—'}</td>
                <td>
                  <code>{l.action}</code>
                </td>
                <td className="small">{l.details ? JSON.stringify(l.details) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
