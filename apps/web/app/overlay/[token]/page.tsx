import { eq } from 'drizzle-orm';
import { isCardBack } from '@/components/UnoCard';
import { db, dbReady, schema } from '@/lib/server/db';
import { OverlayClient } from '@/components/room/OverlayClient';
import { getMessages, isLocale } from '@/lib/i18n';

export default async function OverlayPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { token } = await params;
  const { lang } = await searchParams;
  const locale = lang && isLocale(lang) ? lang : 'uk';
  await dbReady();
  const [owner] = await db.select({ cardBack: schema.users.cardBack }).from(schema.users).where(eq(schema.users.overlayToken, token)).limit(1);
  const cardBack = isCardBack(owner?.cardBack) ? owner.cardBack : 'classic';
  return <OverlayClient token={token} locale={locale} m={getMessages(locale)} cardBack={cardBack} />;
}
