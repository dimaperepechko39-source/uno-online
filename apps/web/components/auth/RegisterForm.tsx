'use client';

import { track } from '@/components/Analytics';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { authClient } from '@/lib/auth-client';
import { authErrorText } from '@/lib/authErrors';
import { format, type Messages } from '@/lib/i18n';
import { NICKNAME_MAX, NICKNAME_MIN, normalizeNickname, validateNickname } from '@/lib/nickname';
import { SocialButtons } from './SocialButtons';

export function RegisterForm({
  locale,
  t,
  google,
  twitch,
  devMail,
  emailSignup = true,
}: {
  locale: string;
  t: Messages['auth'];
  google: boolean;
  twitch: boolean;
  devMail: boolean;
  emailSignup?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get('email')).trim();
    const password = String(form.get('password'));
    const nickname = normalizeNickname(String(form.get('nickname')));
    if (password !== String(form.get('password2'))) return setError(t.errors.PASSWORDS_DIFFER);
    const nickError = validateNickname(nickname);
    if (nickError) return setError(t.errors[nickError]);
    setBusy(true);
    setError(null);
    const { error: err } = await authClient.signUp.email({
      email,
      password,
      name: nickname,
      nickname,
      callbackURL: `/${locale}/profile`,
    });
    setBusy(false);
    if (err) return setError(authErrorText(err, t.errors));
    track('sign_up', { method: 'email' });
    setSentTo(email);
  };

  if (sentTo) {
    return (
      <div className="auth-box">
        <h1>{t.registerTitle}</h1>
        <p className="notice">{format(t.checkEmail, { email: sentTo })}</p>
        {devMail && <p className="muted small">{t.devMailHint}</p>}
      </div>
    );
  }

  return (
    <div className="auth-box">
      <h1>{t.registerTitle}</h1>
      {emailSignup && (
      <form onSubmit={onSubmit} className="form">
        <label>
          {t.nickname}
          <input name="nickname" autoComplete="nickname" required minLength={NICKNAME_MIN} maxLength={NICKNAME_MAX} />
          <span className="hint">{t.nicknameHint}</span>
        </label>
        <label>
          {t.email}
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          {t.password}
          <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
          <span className="hint">{t.passwordHint}</span>
        </label>
        <label>
          {t.passwordRepeat}
          <input name="password2" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? t.loading : t.submitRegister}
        </button>
      </form>
      )}
      <SocialButtons locale={locale} google={google} twitch={twitch} t={t} />
      <p className="small">
        {t.haveAccount} <Link href={`/${locale}/login`}>{t.login}</Link>
      </p>
    </div>
  );
}
