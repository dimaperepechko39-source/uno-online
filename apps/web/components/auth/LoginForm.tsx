'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { authClient } from '@/lib/auth-client';
import { authErrorText } from '@/lib/authErrors';
import type { Messages } from '@/lib/i18n';
import { SocialButtons } from './SocialButtons';

export function LoginForm({ locale, t, google, twitch }: { locale: string; t: Messages['auth']; google: boolean; twitch: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const { error: err } = await authClient.signIn.email({
      email: String(form.get('email')),
      password: String(form.get('password')),
      callbackURL: `/${locale}/profile`,
    });
    setBusy(false);
    if (err) {
      setError(authErrorText(err, t.errors));
      return;
    }
    router.push(`/${locale}`);
    router.refresh();
  };

  return (
    <div className="auth-box">
      <h1>{t.loginTitle}</h1>
      <form onSubmit={onSubmit} className="form">
        <label>
          {t.email}
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          {t.password}
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? t.loading : t.submitLogin}
        </button>
      </form>
      <p className="small">
        <Link href={`/${locale}/forgot-password`}>{t.forgot}</Link>
      </p>
      <SocialButtons locale={locale} google={google} twitch={twitch} t={t} />
      <p className="small">
        {t.noAccount} <Link href={`/${locale}/register`}>{t.register}</Link>
      </p>
    </div>
  );
}
