import type { Metadata } from 'next';
import { eq } from 'drizzle-orm';
import { Avatar } from '@/components/Avatar';
import { OverlayLink } from '@/components/OverlayLink';
import { ProfileForms } from '@/components/ProfileForms';
import { SsoAccountPanel } from '@/components/SsoAccountPanel';
import { FriendsPanel } from '@/components/FriendsPanel';
import { getFriends } from '@/lib/server/friends';
import { RecentGames, StatsBlock } from '@/components/StatsBlock';
import { format, getLocale, getMessages } from '@/lib/i18n';
import { db, schema } from '@/lib/server/db';
import { getProviders } from '@/lib/server/auth';
import { requireSession } from '@/lib/server/session';
import { ssoAccountUrl } from '@/lib/server/env';
import { getRecentGames, getUserStats } from '@/lib/server/stats';

export const metadata: Metadata = { robots: { index: false } };

export default async function ProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  const p = m.profile;
  const session = await requireSession(locale);
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, session.user.id));
  if (!user) return null;
  const accounts = await db
    .select({ id: schema.authAccounts.id, providerId: schema.authAccounts.providerId })
    .from(schema.authAccounts)
    .where(eq(schema.authAccounts.userId, user.id));
  const providers = await getProviders();
  const twitchAccountId = accounts.find((a) => a.providerId === 'twitch')?.id ?? null;
  const linkError = (await searchParams).error ?? null;

  const [stats, recent, friends] = await Promise.all([getUserStats(user.id), getRecentGames(user.id, 10), getFriends(user.id)]);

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

      <FriendsPanel view={friends} m={m} locale={locale} />

      <SsoAccountPanel
        m={m}
        locale={locale}
        email={user.email}
        accountUrl={ssoAccountUrl(locale)}
        twitchAvailable={!!providers.twitch}
        twitchAccountId={twitchAccountId}
        linkError={linkError}
      />

      <OverlayLink m={m} token={user.overlayToken} />

      <ProfileForms
        m={m}
        user={{
          nickname: user.nickname,
          image: user.image,
          soundEnabled: user.soundEnabled,
          notificationsEnabled: user.notificationsEnabled,
          streamerMode: user.streamerMode,
          cardBack: user.cardBack,
        }}
      />
    </div>
  );
}
