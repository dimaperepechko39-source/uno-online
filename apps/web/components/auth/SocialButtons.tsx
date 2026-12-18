'use client';

import { useState } from 'react';
import { authClient } from '@/lib/auth-client';
import type { Messages } from '@/lib/i18n';

export function SocialButtons({
  locale,
  google,
  twitch,
  t,
}: {
  locale: string;
  google: boolean;
  twitch: boolean;
  t: Messages['auth'];
}) {
  const [busy, setBusy] = useState(false);
  if (!google && !twitch) return null;
  const go = async (provider: 'google' | 'twitch') => {
    setBusy(true);
    await authClient.signIn.social({ provider, callbackURL: `/${locale}`, errorCallbackURL: `/${locale}/login` });
    setBusy(false);
  };
  return (
    <>
      <div className="divider">{t.orWith}</div>
      <div className="social">
        {google && (
          <button type="button" className="btn btn-social google" disabled={busy} onClick={() => go('google')}>
            {t.withGoogle}
          </button>
        )}
        {twitch && (
          <button type="button" className="btn btn-social twitch" disabled={busy} onClick={() => go('twitch')}>
            {t.withTwitch}
          </button>
        )}
      </div>
    </>
  );
}
