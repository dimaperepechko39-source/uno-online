import type { Metadata } from 'next';
import { eq } from 'drizzle-orm';
import { Avatar } from '@/components/Avatar';
import { LinkProvider } from '@/components/LinkProvider';
import { OverlayLink } from '@/components/OverlayLink';
import { ProfileForms } from '@/components/ProfileForms';
import { RecentGames, StatsBlock } from '@/components/StatsBlock';
import { format, getLocale, getMessages } from '@/lib/i18n';
import { db, schema } from '@/lib/server/db';
import { getProviders } from '@/lib/server/auth';
import { requireSession } from '@/lib/server/session';
import { getRecentGames, getUserStats } from '@/lib/server/stats';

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
  const providers = await getProviders();
  const linkable = [
    providers.google && !linked.has('google') ? ('google' as const) : null,
    providers.twitch && !linked.has('twitch') ? ('twitch' as const) : null,
  ].filter((x) => x !== null);

  const [stats, recent] = await Promise.all([getUserStats(user.id), getRecentGames(user.id, 10)]);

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
        <StatsBlock m={m} stats={stats} />
        <h3>{p.history}</h3>
        <RecentGames m={m} games={recent} locale={locale} />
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

      <OverlayLink m={m} token={user.overlayToken} />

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
