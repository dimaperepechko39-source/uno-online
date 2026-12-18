import type { Metadata } from 'next';
import { ForgotForm } from '@/components/auth/ForgotForm';
import { getLocale, getMessages } from '@/lib/i18n';
import { smtpConfigured } from '@/lib/server/mail';

export const metadata: Metadata = { robots: { index: false } };

export default async function ForgotPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  return <ForgotForm locale={locale} t={getMessages(locale).auth} devMail={!(await smtpConfigured())} />;
}
