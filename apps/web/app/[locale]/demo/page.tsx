import type { Metadata } from 'next';
import { DemoGame } from '@/components/DemoGame';
import { getLocale, getMessages } from '@/lib/i18n';
import { pageMetadata } from '@/lib/server/seo';
import { getSession } from '@/lib/server/session';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  return pageMetadata('demo', locale, { title: m.nav.demo, description: m.pages.descriptions.demo });
}

export default async function DemoPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const session = await getSession();
  const streamerMode = Boolean((session?.user as { streamerMode?: boolean } | undefined)?.streamerMode);
  return <DemoGame m={getMessages(locale)} locale={locale} streamerMode={streamerMode} />;
}
