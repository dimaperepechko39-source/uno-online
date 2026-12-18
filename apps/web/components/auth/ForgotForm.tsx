'use client';

import { useState, type FormEvent } from 'react';
import { authClient } from '@/lib/auth-client';
import { authErrorText } from '@/lib/authErrors';
import type { Messages } from '@/lib/i18n';

export function ForgotForm({ locale, t, devMail }: { locale: string; t: Messages['auth']; devMail: boolean }) {
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get('email')).trim();
    setState('busy');
    setError(null);
    const { error: err } = await authClient.requestPasswordReset({ email, redirectTo: `/${locale}/reset-password` });
    if (err) {
      setState('idle');
      setError(authErrorText(err, t.errors));
      return;
    }
    setState('sent');
  };

  return (
    <div className="auth-box">
      <h1>{t.forgotTitle}</h1>
      {state === 'sent' ? (
        <>
          <p className="notice">{t.resetSent}</p>
          {devMail && <p className="muted small">{t.devMailHint}</p>}
        </>
      ) : (
        <form onSubmit={onSubmit} className="form">
          <p>{t.forgotText}</p>
          <label>
            {t.email}
            <input name="email" type="email" autoComplete="email" required />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="btn btn-primary" disabled={state === 'busy'}>
            {state === 'busy' ? t.loading : t.sendReset}
          </button>
        </form>
      )}
    </div>
  );
}
