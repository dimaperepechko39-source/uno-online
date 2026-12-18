import type { Metadata } from 'next';
import { RoomClient } from '@/components/room/RoomClient';
import { isCardBack } from '@/components/UnoCard';
import { getLocale, getMessages } from '@/lib/i18n';
import { requireSession } from '@/lib/server/session';
import { getGameSettings } from '@/lib/server/settings';
import { twitchChatStatus } from '@/lib/server/twitchChat';

export const metadata: Metadata = { title: 'UNO Online', robots: { index: false, follow: false } };

export default async function RoomPage({ params }: { params: Promise<{ locale: string; code: string }> }) {
  const { locale: raw, code } = await params;
  const locale = getLocale(raw);
  const session = await requireSession(locale);
  const user = session.user as { id: string; cardBack?: string; streamerMode?: boolean; soundEnabled?: boolean; notificationsEnabled?: boolean };
  const settings = await getGameSettings();
  const feedback = {
    sound: settings.soundsEnabled && user.soundEnabled !== false,
    notify: user.notificationsEnabled !== false,
  };
  return (
    <RoomClient
      m={getMessages(locale)}
      locale={locale}
      code={code.toUpperCase()}
      meId={user.id}
      streamerMode={Boolean(user.streamerMode)}
      feedback={feedback}
      twitch={await twitchChatStatus(user.id)}
      cardBack={isCardBack(user.cardBack) ? user.cardBack : 'classic'}
    />
  );
}
