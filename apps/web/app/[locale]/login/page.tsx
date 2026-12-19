import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SsoStart } from '@/components/auth/SsoStart';
import { getLocale, getMessages } from '@/lib/i18n';
import { getSession } from '@/lib/server/session';

export const metadata: Metadata = { robots: { index: false } };

function safeNext(raw: string | undefined, locale: string): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.includes('\\') ? raw : `/${locale}`;
}

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const locale = getLocale((await params).locale);
  const sp = await searchParams;
  const next = safeNext(sp.next, locale);
  if (await getSession()) redirect(next);
  return (
    <SsoStart
      locale={locale}
      t={getMessages(locale).auth}
      next={next}
      error={sp.error ?? null}
      auto={process.env.E2E_LOCAL_AUTH !== 'on'}
    />
  );
}
