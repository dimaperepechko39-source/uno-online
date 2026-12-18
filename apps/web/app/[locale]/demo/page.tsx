import type { Metadata } from 'next';
import { DemoGame } from '@/components/DemoGame';
import { getLocale, getMessages } from '@/lib/i18n';
import { getSession } from '@/lib/server/session';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const m = getMessages(getLocale((await params).locale));
  return { title: `${m.nav.demo} · UNO Online`, robots: { index: false } };
}

export default async function DemoPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const session = await getSession();
  const streamerMode = Boolean((session?.user as { streamerMode?: boolean } | undefined)?.streamerMode);
  return <DemoGame locale={locale} streamerMode={streamerMode} />;
}
