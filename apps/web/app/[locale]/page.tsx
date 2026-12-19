import { BrandLogo } from '@/components/BrandLogo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd, SeoText } from '@/components/content/ContentPage';
import { Avatar } from '@/components/Avatar';
import { AutoRefresh, CreateRoomForm, JoinRoomForm } from '@/components/room/HomeActions';
import { RecentGames, StatsBlock } from '@/components/StatsBlock';
import { ChatBox } from '@/components/ChatBox';
import { CardBack, UnoCard } from '@/components/UnoCard';
import { format, getLocale, getMessages, type Locale, type Messages } from '@/lib/i18n';
import { BASE_URL } from '@/lib/server/env';
import { pageMetadata, pageSeo } from '@/lib/server/seo';
import { getSession } from '@/lib/server/session';
import { getSiteSettings } from '@/lib/server/site';
import { getGameSettings } from '@/lib/server/settings';
import { getPublicRooms, getRecentGames, getUserStats } from '@/lib/server/stats';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  return pageMetadata('home', locale, { title: m.meta.title, description: m.meta.description });
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  const session = await getSession();
  if (session) {
    const user = session.user as { id: string; nickname?: string; name: string; image?: string | null };
    return <Dashboard locale={locale} m={m} user={{ id: user.id, nickname: user.nickname ?? user.name, image: user.image ?? null }} />;
  }
  const [seo, { system }] = await Promise.all([pageSeo('home', locale), getSiteSettings()]);
  return <Landing locale={locale} m={m} h1={seo.h1} seoText={seo.text} projectName={system.projectName} logoUrl={system.logoUrl} />;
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

      <ChatBox m={m} locale={locale} meId={user.id} />

      <section className="panel">
        <h2>{m.room.yourStats}</h2>
        <StatsBlock m={m} stats={stats} />
        <h3>{m.room.recentGames}</h3>
        <RecentGames m={m} games={recent} locale={locale} />
      </section>
    </div>
  );
}

function Landing({
  locale,
  m,
  h1,
  seoText,
  projectName,
  logoUrl,
}: {
  locale: Locale;
  m: Messages;
  h1?: string;
  seoText?: string;
  projectName: string;
  logoUrl: string | null;
}) {
  const site = `${BASE_URL}/${locale}`;
  const structured = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': `${BASE_URL}/#website`, url: site, name: projectName, inLanguage: locale === 'uk' ? 'uk-UA' : 'en' },
      {
        '@type': 'Organization',
        '@id': `${BASE_URL}/#organization`,
        name: projectName,
        url: BASE_URL,
        logo: `${BASE_URL}${logoUrl ?? '/icon.svg'}`,
      },
      {
        '@type': 'SoftwareApplication',
        name: projectName,
        url: site,
        applicationCategory: 'GameApplication',
        operatingSystem: 'Web browser',
        description: m.meta.description,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'UAH' },
      },
    ],
  };
  return (
    <div className="home">
      <JsonLd data={structured} />
      <section className="hero">
        <div className="hero-cards" aria-hidden="true">
          <UnoCard card={{ id: 'h1', kind: 'number', color: 'red', value: 7 }} width={96} className="fan fan-1" />
          <UnoCard card={{ id: 'h2', kind: 'skip', color: 'blue', value: null }} width={96} className="fan fan-2" />
          <UnoCard card={{ id: 'h3', kind: 'wild4', color: null, value: null }} width={96} className="fan fan-3" />
          <UnoCard card={{ id: 'h4', kind: 'draw2', color: 'green', value: null }} width={96} className="fan fan-4" />
          <CardBack width={96} className="fan fan-5" />
        </div>
        {h1 ? (
          <h1>{h1}</h1>
        ) : (
          <h1 aria-label="UNO Online">
            <BrandLogo big />
          </h1>
        )}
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
      <p className="home-links">
        <Link href={`/${locale}/how-to-play`}>{m.footerLinks.howToPlay}</Link> · <Link href={`/${locale}/rules`}>{m.nav.rules}</Link> ·{' '}
        <Link href={`/${locale}/faq`}>{m.footerLinks.faq}</Link>
      </p>
      <SeoText text={seoText} />
    </div>
  );
}
