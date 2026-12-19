import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SsoStart } from '@/components/auth/SsoStart';
import { getLocale, getMessages } from '@/lib/i18n';
import { pageMetadata } from '@/lib/server/seo';
import { getSession } from '@/lib/server/session';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  return pageMetadata('register', locale, { title: m.auth.registerTitle, description: m.pages.descriptions.register });
}

/** Sign-up happens once on web.if.ua: the shared account works in every game. */
export default async function RegisterPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  if (await getSession()) redirect(`/${locale}/profile`);
  return <SsoStart locale={locale} t={getMessages(locale).auth} next={`/${locale}/profile`} create error={null} />;
}
