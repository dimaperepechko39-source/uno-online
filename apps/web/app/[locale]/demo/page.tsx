import type { Metadata } from 'next';
import { DemoGame } from '@/components/DemoGame';
import { getLocale, getMessages } from '@/lib/i18n';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const m = getMessages(getLocale((await params).locale));
  return { title: `${m.nav.demo} · UNO Online`, robots: { index: false } };
}

export default async function DemoPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  return <DemoGame locale={locale} />;
}
