import { BrandingForm, SecretsForm, SystemSettingsForm, type SecretField } from '@/components/admin/SettingsForms';
import { getLocale, getMessages } from '@/lib/i18n';
import { requireStaff } from '@/lib/server/admin';
import { BASE_URL } from '@/lib/server/env';
import { getSecrets, getSystemSettings, maskSecret, type SecretSettings } from '@/lib/server/settings';

export default async function AdminSystem({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  await requireStaff(locale, true);
  const [settings, secrets] = await Promise.all([getSystemSettings(), getSecrets()]);
  // Only masked values ever reach the browser.
  const field = (key: keyof SecretSettings, label: string, secret = false): SecretField => ({
    key,
    label,
    secret,
    current: secret ? maskSecret(secrets[key]) : secrets[key],
  });
  const groups = [
    { title: 'Google', fields: [field('googleClientId', 'Client ID'), field('googleClientSecret', 'Client secret', true)] },
    { title: 'Twitch', fields: [field('twitchClientId', 'Client ID'), field('twitchClientSecret', 'Client secret', true)] },
    {
      title: 'SMTP',
      fields: [
        field('smtpHost', 'Host'),
        field('smtpPort', 'Port'),
        field('smtpSecure', 'Secure (true/false)'),
        field('smtpUser', 'User'),
        field('smtpPassword', 'Password', true),
        field('mailFrom', 'From'),
      ],
    },
  ];
  return (
    <>
      <h1>{m.admin.nav.system}</h1>
      <SystemSettingsForm m={m} settings={settings} />
      <div className="grid-2">
        <BrandingForm m={m} kind="logo" url={settings.logoUrl} />
        <BrandingForm m={m} kind="favicon" url={settings.faviconUrl} />
      </div>
      <SecretsForm
        m={m}
        groups={groups}
        callbacks={[`${BASE_URL}/api/auth/callback/google`, `${BASE_URL}/api/auth/callback/twitch`]}
      />
    </>
  );
}
