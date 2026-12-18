import type { Metadata } from 'next';
import { eq } from 'drizzle-orm';
import { Avatar } from '@/components/Avatar';
import { LinkProvider } from '@/components/LinkProvider';
import { ProfileForms } from '@/components/ProfileForms';
import { format, getLocale, getMessages } from '@/lib/i18n';
import { db, schema } from '@/lib/server/db';
import { googleConfigured, twitchConfigured } from '@/lib/server/env';
import { requireSession } from '@/lib/server/session';

export const metadata: Metadata = { robots: { index: false } };

export default async function ProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  const p = m.profile;
  const session = await requireSession(locale);
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, session.user.id));
  if (!user) return null;
  const accounts = await db
    .select({ providerId: schema.authAccounts.providerId })
    .from(schema.authAccounts)
    .where(eq(schema.authAccounts.userId, user.id));
  const linked = new Set(accounts.map((a) => a.providerId));
  const providerName = (id: string) => (p.providerNames as Record<string, string>)[id] ?? id;
  const linkable = [
    googleConfigured && !linked.has('google') ? ('google' as const) : null,
    twitchConfigured && !linked.has('twitch') ? ('twitch' as const) : null,
  ].filter((x) => x !== null);

  // Match statistics arrive with online games (stage 3).
  const stats = { played: 0, wins: 0, losses: 0 };
  const winRate = stats.played ? Math.round((stats.wins / stats.played) * 100) : 0;

  return (
    <div className="profile">
      <header className="profile-head">
        <Avatar src={user.image} name={user.nickname} size={88} />
        <div>
          <h1>{user.nickname}</h1>
          <p className="muted">
            {user.email} · {p.registered} {user.createdAt.toLocaleDateString(locale === 'uk' ? 'uk-UA' : 'en-GB')}
          </p>
        </div>
      </header>

      <section className="panel">
        <h2>{p.stats}</h2>
        <div className="stats">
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
            <strong>{winRate}%</strong>
            <span>{p.winRate}</span>
          </div>
        </div>
        <h3>{p.history}</h3>
        <p className="muted">{p.noGames}</p>
      </section>

      <section className="panel">
        <h2>{p.providers}</h2>
        <ul className="providers">
          {[...linked].map((id) => (
            <li key={id}>✓ {providerName(id)}</li>
          ))}
        </ul>
        <div className="row">
          {linkable.map((id) => (
            <LinkProvider key={id} provider={id} label={format(p.link, { provider: providerName(id) })} locale={locale} />
          ))}
        </div>
      </section>

      <ProfileForms
        m={m}
        user={{
          nickname: user.nickname,
          image: user.image,
          soundEnabled: user.soundEnabled,
          notificationsEnabled: user.notificationsEnabled,
          streamerMode: user.streamerMode,
        }}
      />
    </div>
  );
}
