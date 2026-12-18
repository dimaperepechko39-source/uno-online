'use client';

import { useEffect, useRef, useState } from 'react';
import { authClient, SSO_PROVIDER } from '@/lib/auth-client';
import type { Messages } from '@/lib/i18n';

/**
 * Sign-in and sign-up both happen on web.if.ua (one account for every game).
 * This page sends the player there at once; the button is a fallback.
 */
export function SsoStart({
  locale,
  t,
  next,
  create = false,
  error,
  auto = true,
}: {
  locale: string;
  t: Messages['auth'];
  next: string;
  create?: boolean;
  error: string | null;
  /** Off only in the automated tests, which run without the portal. */
  auto?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  const go = async () => {
    setBusy(true);
    const { error: err } = await authClient.signIn.social({
      provider: SSO_PROVIDER,
      callbackURL: next,
      errorCallbackURL: `/${locale}/login?error=sso`,
      additionalParams: { ui_locales: locale, ...(create ? { prompt: 'create' } : {}) },
    });
    if (err) setBusy(false);
  };

  useEffect(() => {
    // After a failed attempt, wait for a click instead of looping.
    if (started.current || error || !auto) return;
    started.current = true;
    void go();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="auth-box">
      <h1>{t.ssoTitle}</h1>
      <p>{t.ssoText}</p>
      {error && (
        <p className="form-error" role="alert">
          {t.errors.generic}
        </p>
      )}
      {busy && !error && <p className="muted small">{t.ssoRedirecting}</p>}
      <button type="button" className="btn btn-primary" disabled={busy} onClick={go}>
        {busy ? t.loading : t.ssoButton}
      </button>
    </div>
  );
}
