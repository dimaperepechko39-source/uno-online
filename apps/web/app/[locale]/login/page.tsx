import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/auth/LoginForm';
import { getLocale, getMessages } from '@/lib/i18n';
import { getProviders } from '@/lib/server/auth';
import { getSession } from '@/lib/server/session';

export const metadata: Metadata = { robots: { index: false } };

export default async function LoginPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  if (await getSession()) redirect(`/${locale}/profile`);
  const providers = await getProviders();
  return <LoginForm locale={locale} t={getMessages(locale).auth} google={!!providers.google} twitch={!!providers.twitch} />;
}
