import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { RegisterForm } from '@/components/auth/RegisterForm';
import { getLocale, getMessages } from '@/lib/i18n';
import { googleConfigured, twitchConfigured } from '@/lib/server/env';
import { getSession } from '@/lib/server/session';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const m = getMessages(getLocale((await params).locale));
  return { title: `${m.auth.registerTitle} · UNO Online` };
}

export default async function RegisterPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  if (await getSession()) redirect(`/${locale}/profile`);
  return (
    <RegisterForm
      locale={locale}
      t={getMessages(locale).auth}
      google={googleConfigured}
      twitch={twitchConfigured}
      devMail={!process.env.SMTP_HOST}
    />
  );
}
