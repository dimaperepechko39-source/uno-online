import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ResetForm } from '@/components/auth/ResetForm';
import { getLocale, getMessages } from '@/lib/i18n';

export const metadata: Metadata = { robots: { index: false } };

export default async function ResetPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  return (
    <Suspense>
      <ResetForm locale={locale} t={getMessages(locale).auth} />
    </Suspense>
  );
}
