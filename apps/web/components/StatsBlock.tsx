import type { Messages } from '@/lib/i18n';
import type { RecentGame, UserStats } from '@/lib/server/stats';

export function StatsBlock({ m, stats }: { m: Messages; stats: UserStats }) {
  const p = m.profile;
  return (
    <div className="stats">
      <div className="stat-rating">
        <strong>{stats.rating}</strong>
        <span>{p.rating}</span>
      </div>
      <div>
        <strong>{stats.played}</strong>
        <span>{p.played}</span>
      </div>
      <div>
        <strong>{stats.wins}</strong>
        <span>{p.wins}</span>
      </div>
      <div>
        <strong>{stats.losses}</strong>
        <span>{p.losses}</span>
      </div>
      <div>
        <strong>{stats.winRate}%</strong>
        <span>{p.winRate}</span>
      </div>
    </div>
  );
}

export function RecentGames({ m, games, locale }: { m: Messages; games: RecentGame[]; locale: string }) {
  const p = m.profile;
  if (!games.length) return <p className="muted">{p.noGames}</p>;
  const fmt = new Intl.DateTimeFormat(locale === 'uk' ? 'uk-UA' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' });
  return (
    <table className="history">
      <tbody>
        {games.map((g) => (
          <tr key={g.id}>
            <td className={g.won ? 'win' : 'loss'}>{g.won ? p.win : p.loss}</td>
            <td>{fmt.format(g.finishedAt)}</td>
            <td className="muted">
              {g.players} {p.playersShort}
            </td>
            <td className="muted">{g.won ? '' : `${p.winnerLabel}: ${g.winnerNickname ?? '?'}`}</td>
            <td className={g.ratingDelta && g.ratingDelta > 0 ? 'win' : 'loss'}>
              {g.ratingDelta ? (g.ratingDelta > 0 ? `+${g.ratingDelta}` : g.ratingDelta) : ''}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
