import type { Metadata } from 'next';
import Link from 'next/link';
import { Avatar } from '@/components/Avatar';
import { SeoText } from '@/components/content/ContentPage';
import { getLocale, getMessages } from '@/lib/i18n';
import { pageMetadata, pageSeo } from '@/lib/server/seo';
import { getSession } from '@/lib/server/session';
import { getLeaderboard } from '@/lib/server/stats';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  return pageMetadata('rating', locale, { title: m.leaderboard.title, description: m.pages.descriptions.rating });
}

export default async function RatingPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  const l = m.leaderboard;
  const [seo, rows, session] = await Promise.all([pageSeo('rating', locale), getLeaderboard(100), getSession()]);
  const meId = session?.user.id;
  return (
    <div className="content-page leaderboard">
      <h1>{seo.h1 ?? l.title}</h1>
      <p className="muted">{l.intro}</p>
      {rows.length ? (
        <table className="leader-table">
          <thead>
            <tr>
              <th>#</th>
              <th>{l.player}</th>
              <th>{l.rating}</th>
              <th>{l.games}</th>
              <th>{l.wins}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id} className={r.id === meId ? 'me' : undefined}>
                <td className={`place place-${i + 1}`}>{i + 1}</td>
                <td>
                  <Link href={`/${locale}/player/${encodeURIComponent(r.nickname)}`} className="leader-player">
                    <Avatar src={r.image} name={r.nickname} size={28} />
                    {r.nickname}
                  </Link>
                </td>
                <td className="leader-rating">{r.rating}</td>
                <td>{r.played}</td>
                <td>{r.wins}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="panel">{l.empty}</p>
      )}
      <SeoText text={seo.text} />
    </div>
  );
}
