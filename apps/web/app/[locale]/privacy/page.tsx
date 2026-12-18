import type { Metadata } from 'next';
import { ContentPage } from '@/components/content/ContentPage';
import { getLocale, getMessages } from '@/lib/i18n';
import { pageMetadata } from '@/lib/server/seo';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = getLocale((await params).locale);
  const page = getMessages(locale).pages.privacy;
  return pageMetadata('privacy', locale, page);
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  const page = m.pages.privacy;
  return <ContentPage pageKey="privacy" locale={locale} title={page.title} sections={page.sections} lead={page.description} layout="doc" note={m.pages.draft} />;
}
