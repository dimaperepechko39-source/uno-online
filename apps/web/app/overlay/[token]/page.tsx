import { OverlayClient } from '@/components/room/OverlayClient';
import { isLocale } from '@/lib/i18n';

export default async function OverlayPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { token } = await params;
  const { lang } = await searchParams;
  return <OverlayClient token={token} locale={lang && isLocale(lang) ? lang : 'uk'} />;
}
