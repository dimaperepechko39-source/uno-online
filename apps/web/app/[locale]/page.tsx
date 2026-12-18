import Link from 'next/link';
import { Avatar } from '@/components/Avatar';
import { AutoRefresh, CreateRoomForm, JoinRoomForm } from '@/components/room/HomeActions';
import { RecentGames, StatsBlock } from '@/components/StatsBlock';
import { CardBack, UnoCard } from '@/components/UnoCard';
import { format, getLocale, getMessages, type Locale, type Messages } from '@/lib/i18n';
import { getSession } from '@/lib/server/session';
import { getGameSettings } from '@/lib/server/settings';
import { getPublicRooms, getRecentGames, getUserStats } from '@/lib/server/stats';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  const session = await getSession();
  if (session) {
    const user = session.user as { id: string; nickname?: string; name: string; image?: string | null };
    return <Dashboard locale={locale} m={m} user={{ id: user.id, nickname: user.nickname ?? user.name, image: user.image ?? null }} />;
  }
  return <Landing locale={locale} m={m} />;
}

async function Dashboard({ locale, m, user }: { locale: Locale; m: Messages; user: { id: string; nickname: string; image: string | null } }) {
  const [stats, recent, rooms, settings] = await Promise.all([getUserStats(user.id), getRecentGames(user.id, 5), getPublicRooms(), getGameSettings()]);
  return (
    <div className="dashboard">
      <header className="profile-head">
        <Avatar src={user.image} name={user.nickname} size={64} />
        <div>
          <h1>{format(m.room.hello, { name: user.nickname })}</h1>
          <p className="muted">
            <Link href={`/${locale}/profile`}>{m.profile.title}</Link> · <Link href={`/${locale}/demo`}>{m.nav.demo}</Link>
          </p>
        </div>
      </header>

      <div className="dash-grid">
        <CreateRoomForm
          locale={locale}
          m={m}
          nickname={user.nickname}
          limits={{
            minPlayers: settings.minPlayers,
            maxPlayers: settings.maxPlayers,
            allowPublic: settings.allowPublicRooms,
            allowPrivate: settings.allowPrivateRooms,
          }}
        />
        <div className="dash-col">
          <JoinRoomForm locale={locale} m={m} />
          <section className="panel">
            <h2>{m.room.publicRooms}</h2>
            <AutoRefresh />
            {rooms.length === 0 ? (
              <p className="muted">{m.room.noPublicRooms}</p>
            ) : (
              <ul className="room-list">
                {rooms.map((r) => (
                  <li key={r.code}>
                    <span>
                      <strong>{r.name}</strong>
                      <span className="muted small"> · {r.ownerNickname}</span>
                    </span>
                    <span className="muted">
                      {r.players}/{r.maxPlayers}
                    </span>
                    <Link className="btn btn-small" href={`/${locale}/room/${r.code}`}>
                      {m.room.enter}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <section className="panel">
        <h2>{m.room.yourStats}</h2>
        <StatsBlock m={m} stats={stats} />
        <h3>{m.room.recentGames}</h3>
        <RecentGames m={m} games={recent} locale={locale} />
      </section>
    </div>
  );
}

function Landing({ locale, m }: { locale: Locale; m: Messages }) {
  return (
    <div className="home">
      <section className="hero">
        <div className="hero-cards" aria-hidden="true">
          <UnoCard card={{ id: 'h1', kind: 'number', color: 'red', value: 7 }} width={96} className="fan fan-1" />
          <UnoCard card={{ id: 'h2', kind: 'skip', color: 'blue', value: null }} width={96} className="fan fan-2" />
          <UnoCard card={{ id: 'h3', kind: 'wild4', color: null, value: null }} width={96} className="fan fan-3" />
          <UnoCard card={{ id: 'h4', kind: 'draw2', color: 'green', value: null }} width={96} className="fan fan-4" />
          <CardBack width={96} className="fan fan-5" />
        </div>
        <h1>
          <span className="logo-uno big">UNO</span> Online
        </h1>
        <p className="tagline">{m.home.tagline}</p>
        <div className="hero-actions">
          <Link href={`/${locale}/register`} className="btn btn-primary">
            {m.auth.register}
          </Link>
          <Link href={`/${locale}/login`} className="btn">
            {m.auth.login}
          </Link>
          <Link href={`/${locale}/demo`} className="btn">
            {m.home.playDemo}
          </Link>
        </div>
        <p className="muted">{m.room.loginToPlay}</p>
      </section>
      <section className="features">
        {m.home.features.map((f) => (
          <article key={f.title} className="feature">
            <h2>{f.title}</h2>
            <p>{f.text}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
