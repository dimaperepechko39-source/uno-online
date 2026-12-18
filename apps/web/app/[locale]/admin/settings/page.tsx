import { GameSettingsForm } from '@/components/admin/SettingsForms';
import { getLocale, getMessages } from '@/lib/i18n';
import { requireStaff } from '@/lib/server/admin';
import { getGameSettings } from '@/lib/server/settings';

export default async function AdminSettings({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  await requireStaff(locale, true);
  const settings = await getGameSettings();
  return (
    <>
      <h1>{m.admin.nav.settings}</h1>
      <GameSettingsForm m={m} settings={settings} />
    </>
  );
}
