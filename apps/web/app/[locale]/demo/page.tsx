import type { Metadata } from 'next';
import { DemoGame } from '@/components/DemoGame';
import { isCardBack } from '@/components/UnoCard';
import { getLocale, getMessages } from '@/lib/i18n';
import { pageMetadata } from '@/lib/server/seo';
import { getSession } from '@/lib/server/session';
import { getGameSettings } from '@/lib/server/settings';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  return pageMetadata('demo', locale, { title: m.nav.demo, description: m.pages.descriptions.demo });
}

export default async function DemoPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const session = await getSession();
  const user = session?.user as { streamerMode?: boolean; soundEnabled?: boolean; cardBack?: string } | undefined;
  const settings = await getGameSettings();
  const sound = settings.soundsEnabled && user?.soundEnabled !== false;
  return <DemoGame m={getMessages(locale)} locale={locale} streamerMode={Boolean(user?.streamerMode)} sound={sound} relay={Boolean(user)} cardBack={isCardBack(user?.cardBack) ? user.cardBack : 'classic'} />;
}
