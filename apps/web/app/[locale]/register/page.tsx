import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { RegisterForm } from '@/components/auth/RegisterForm';
import { getLocale, getMessages } from '@/lib/i18n';
import { pageMetadata } from '@/lib/server/seo';
import { getProviders } from '@/lib/server/auth';
import { smtpConfigured } from '@/lib/server/mail';
import { getSession } from '@/lib/server/session';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  return pageMetadata('register', locale, { title: m.auth.registerTitle, description: m.pages.descriptions.register });
}

export default async function RegisterPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  if (await getSession()) redirect(`/${locale}/profile`);
  const providers = await getProviders();
  return (
    <RegisterForm
      locale={locale}
      t={getMessages(locale).auth}
      google={!!providers.google}
      twitch={!!providers.twitch}
      devMail={!(await smtpConfigured())}
      emailSignup={providers.emailSignup}
    />
  );
}
