import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { sql } from 'drizzle-orm';
import { acceptFriendAction, addFriend } from '@/app/[locale]/friends/actions';
import { Avatar } from '@/components/Avatar';
import { RecentGames, StatsBlock } from '@/components/StatsBlock';
import { format, getLocale, getMessages } from '@/lib/i18n';
import { db, dbReady, schema } from '@/lib/server/db';
import { relation } from '@/lib/server/friends';
import { getSession } from '@/lib/server/session';
import { getRecentGames, getUserStats } from '@/lib/server/stats';

export const metadata: Metadata = { robots: { index: false, follow: true } };

async function findPlayer(nickname: string) {
  await dbReady();
  const [u] = await db
    .select({ id: schema.users.id, nickname: schema.users.nickname, image: schema.users.image, rating: schema.users.rating, banned: schema.users.banned, createdAt: schema.users.createdAt })
    .from(schema.users)
    .where(sql`lower(${schema.users.nickname}) = lower(${nickname})`)
    .limit(1);
  return u && !u.banned ? u : null;
}

export default async function PlayerPage({ params }: { params: Promise<{ locale: string; nickname: string }> }) {
  const { locale: raw, nickname } = await params;
  const locale = getLocale(raw);
  const m = getMessages(locale);
  const p = m.player;
  const player = await findPlayer(decodeURIComponent(nickname));
  if (!player) notFound();
  const session = await getSession();
  const meId = session?.user.id ?? null;
  const [stats, recent, rel, [place]] = await Promise.all([
    getUserStats(player.id),
    getRecentGames(player.id, 10),
    meId && meId !== player.id ? relation(meId, player.id) : Promise.resolve(null),
    db
      .select({ n: sql<number>`count(*)::int + 1` })
      .from(schema.users)
      .where(sql`${schema.users.rating} > ${player.rating}`),
  ]);
  return (
    <div className="profile">
      <header className="profile-head">
        <Avatar src={player.image} name={player.nickname} size={88} />
        <div>
          <h1>{player.nickname}</h1>
          <p className="muted">
            {m.profile.registered} {player.createdAt.toLocaleDateString(locale === 'uk' ? 'uk-UA' : 'en-GB')}
            {stats.played > 0 && place && <> · {format(p.place, { n: place.n })}</>}
          </p>
          <div className="row">
            {meId === player.id && (
              <Link href={`/${locale}/profile`} className="btn btn-small">
                {p.itsYou}
              </Link>
            )}
            {rel === 'none' && (
              <form action={addFriend}>
                <input type="hidden" name="id" value={player.id} />
                <button className="btn btn-small btn-primary">{p.addFriend}</button>
              </form>
            )}
            {rel === 'sent' && <span className="tag">{p.requestSent}</span>}
            {rel === 'received' && (
              <form action={acceptFriendAction}>
                <input type="hidden" name="id" value={player.id} />
                <button className="btn btn-small btn-primary">{p.accept}</button>
              </form>
            )}
            {rel === 'friends' && <span className="tag">✓ {p.friends}</span>}
          </div>
        </div>
      </header>
      <section className="panel">
        <h2>{m.profile.stats}</h2>
        <StatsBlock m={m} stats={stats} />
        <h3>{m.profile.history}</h3>
        <RecentGames m={m} games={recent} locale={locale} />
      </section>
    </div>
  );
}
