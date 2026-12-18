import { ConfirmButton } from '@/components/admin/ConfirmButton';
import { getLocale, getMessages } from '@/lib/i18n';
import { matchHistory, recentErrors } from '@/lib/server/adminData';
import { roomManager } from '@/lib/server/rooms';
import { deleteRoom, endGame } from '../actions';

export const dynamic = 'force-dynamic';

export default async function AdminGames({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  const g = m.admin.games;
  const manager = roomManager();
  const rooms = manager?.adminRooms() ?? [];
  const [history, errors] = await Promise.all([matchHistory(30), recentErrors(30)]);
  const fmt = new Intl.DateTimeFormat(locale === 'uk' ? 'uk-UA' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' });
  return (
    <>
      <h1>{m.admin.nav.games}</h1>
      {!manager && <p className="form-error">{m.admin.dash.serverOff}</p>}
      <h2>{g.activeRooms}</h2>
      {rooms.length === 0 ? (
        <p className="muted">{g.noRooms}</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th>{g.room}</th>
              <th>{g.code}</th>
              <th>{g.status}</th>
              <th>{g.players}</th>
              <th>{g.turn}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rooms.map((r) => (
              <tr key={r.code}>
                <td>{r.name}</td>
                <td>
                  <code>{r.code}</code>
                </td>
                <td>
                  {r.status === 'playing' ? g.playing : g.waiting}
                  {r.game?.paused && <span className="muted small"> ({g.paused})</span>}
                </td>
                <td className="small">
                  {r.game
                    ? r.game.cards.map((c) => `${c.nickname} (${c.count})`).join(', ')
                    : r.players.map((p) => p.nickname + (p.online ? '' : ' ⦸')).join(', ')}
                  {' '}
                  <span className="muted">
                    {r.players.length}/{r.maxPlayers}
                  </span>
                </td>
                <td>{r.game ? `${r.game.current} · #${r.game.seq}` : '—'}</td>
                <td className="row">
                  {r.game && <ConfirmButton action={endGame.bind(null, r.code)} confirm={g.endConfirm} label={g.endGame} />}
                  <ConfirmButton action={deleteRoom.bind(null, r.code)} confirm={g.deleteConfirm} label={g.deleteRoom} className="btn btn-small btn-danger" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>{g.history}</h2>
      {history.length === 0 ? (
        <p className="muted">{g.noHistory}</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th>{g.started}</th>
              <th>{g.finishedAt}</th>
              <th>{g.room}</th>
              <th>{g.players}</th>
              <th>{g.result}</th>
            </tr>
          </thead>
          <tbody>
            {history.map((x) => (
              <tr key={x.id}>
                <td>{fmt.format(x.startedAt)}</td>
                <td>{x.finishedAt ? fmt.format(x.finishedAt) : '—'}</td>
                <td>
                  {x.room ?? '—'} {x.code && <code className="small">{x.code}</code>}
                </td>
                <td className="small">{x.players.map((p) => `${p.nickname} (${p.cardsLeft ?? '?'})`).join(', ')}</td>
                <td>
                  {x.status === 'finished'
                    ? `${g.winner}: ${x.winner ?? '—'} · ${x.winnerPoints ?? 0}`
                    : x.status === 'aborted'
                      ? g.aborted
                      : g.active}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>{g.errors}</h2>
      {errors.length === 0 ? (
        <p className="muted">{g.noErrors}</p>
      ) : (
        <table className="admin-table">
          <tbody>
            {errors.map((e) => (
              <tr key={e.id}>
                <td>{fmt.format(e.createdAt)}</td>
                <td>
                  <code>{e.roomCode ?? '—'}</code>
                </td>
                <td className="small">{e.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
