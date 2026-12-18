'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { authClient } from '@/lib/auth-client';
import { authErrorText } from '@/lib/authErrors';
import type { Messages } from '@/lib/i18n';

export function ResetForm({ locale, t }: { locale: string; t: Messages['auth'] }) {
  const params = useSearchParams();
  const token = params.get('token');
  const linkError = params.get('error');
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<string | null>(linkError || !token ? t.errors.INVALID_TOKEN : null);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get('password'));
    if (password !== String(form.get('password2'))) return setError(t.errors.PASSWORDS_DIFFER);
    setState('busy');
    setError(null);
    const { error: err } = await authClient.resetPassword({ newPassword: password, token: token ?? '' });
    if (err) {
      setState('idle');
      setError(authErrorText(err, t.errors));
      return;
    }
    setState('done');
  };

  return (
    <div className="auth-box">
      <h1>{t.resetTitle}</h1>
      {state === 'done' ? (
        <p className="notice">
          {t.resetDone} <Link href={`/${locale}/login`}>{t.login}</Link>
        </p>
      ) : (
        <form onSubmit={onSubmit} className="form">
          <label>
            {t.newPassword}
            <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
            <span className="hint">{t.passwordHint}</span>
          </label>
          <label>
            {t.passwordRepeat}
            <input name="password2" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error} {(!token || linkError) && <Link href={`/${locale}/forgot-password`}>{t.forgot}</Link>}
            </p>
          )}
          <button className="btn btn-primary" disabled={state === 'busy' || !token}>
            {state === 'busy' ? t.loading : t.savePassword}
          </button>
        </form>
      )}
    </div>
  );
}
