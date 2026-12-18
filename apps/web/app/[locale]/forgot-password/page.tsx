import { redirect } from 'next/navigation';
import { getLocale } from '@/lib/i18n';
import { SSO_URL } from '@/lib/server/env';

/** Passwords belong to the shared web.if.ua account. */
export default async function ForgotPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  redirect(`${SSO_URL}${locale === 'en' ? '/en' : ''}/forgot-password`);
}
