import type { Metadata } from 'next';
import { RoomClient } from '@/components/room/RoomClient';
import { getLocale } from '@/lib/i18n';
import { requireSession } from '@/lib/server/session';

export const metadata: Metadata = { title: 'UNO Online', robots: { index: false, follow: false } };

export default async function RoomPage({ params }: { params: Promise<{ locale: string; code: string }> }) {
  const { locale: raw, code } = await params;
  const locale = getLocale(raw);
  const session = await requireSession(locale);
  const user = session.user as { id: string; streamerMode?: boolean };
  return <RoomClient locale={locale} code={code.toUpperCase()} meId={user.id} streamerMode={Boolean(user.streamerMode)} />;
}
