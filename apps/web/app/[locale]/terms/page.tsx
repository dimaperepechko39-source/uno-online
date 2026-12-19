import type { Metadata } from 'next';
import { ContentPage } from '@/components/content/ContentPage';
import { getLocale, getMessages } from '@/lib/i18n';
import { pageMetadata } from '@/lib/server/seo';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = getLocale((await params).locale);
  const page = getMessages(locale).pages.terms;
  return pageMetadata('terms', locale, page);
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  const page = m.pages.terms;
  return <ContentPage pageKey="terms" locale={locale} title={page.title} sections={page.sections} lead={page.description} layout="doc" note={m.pages.draft} />;
}
