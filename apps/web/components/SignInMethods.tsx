'use client';

import { useActionState } from 'react';
import { addPassword, unlinkProvider, type ActionState } from '@/app/[locale]/profile/actions';
import { authClient } from '@/lib/auth-client';
import { authErrorText } from '@/lib/authErrors';
import { format, type Messages } from '@/lib/i18n';

type Method = { id: string; accountId: string | null };

function errorText(state: ActionState | string | null, m: Messages): string | null {
  const code = typeof state === 'string' ? state : state && !state.ok ? state.error : null;
  if (!code) return null;
  const own = m.profile.errors as Record<string, string>;
  return own[code] ?? authErrorText({ code }, m.auth.errors);
}

function UnlinkButton({ accountId, m }: { accountId: string; m: Messages }) {
  const [state, action, pending] = useActionState(unlinkProvider, null);
  return (
    <form action={action} className="inline-form">
      <input type="hidden" name="accountId" value={accountId} />
      <button className="btn btn-small btn-ghost" disabled={pending}>
        {m.profile.unlink}
      </button>
      {errorText(state, m) && <span className="form-error">{errorText(state, m)}</span>}
    </form>
  );
}

/**
 * Sign-in methods on the profile page: Google, Twitch and email + password can
 * all point to one account, so the player may sign in with any of them.
 */
export function SignInMethods({
  m,
  locale,
  email,
  methods,
  available,
  linkError,
}: {
  m: Messages;
  locale: string;
  email: string;
  methods: Method[];
  available: ('google' | 'twitch')[];
  linkError: string | null;
}) {
  const p = m.profile;
  const names = p.providerNames as Record<string, string>;
  const has = (id: string) => methods.some((x) => x.id === id);
  const canUnlink = methods.length > 1;
  const [pwState, pwAction, pwPending] = useActionState(addPassword, null);
  const rows: string[] = ['credential', ...available.filter((x) => x !== ('credential' as string))];
  for (const x of methods) if (!rows.includes(x.id)) rows.push(x.id);

  return (
    <section className="panel">
      <h2>{p.providers}</h2>
      <p className="hint">{p.linkedNote}</p>
      {errorText(linkError, m) && <p className="form-error">{errorText(linkError, m)}</p>}
      <ul className="signin-methods">
        {rows.map((id) => {
          const method = methods.find((x) => x.id === id);
          return (
            <li key={id} className={method ? 'on' : ''}>
              <span className={`signin-icon signin-${id}`} aria-hidden="true" />
              <span className="signin-name">
                {names[id] ?? id}
                {method && <span className="signin-check"> ✓</span>}
              </span>
              {method ? (
                canUnlink && method.accountId && <UnlinkButton accountId={method.accountId} m={m} />
              ) : id === 'google' || id === 'twitch' ? (
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() =>
                    authClient.linkSocial({
                      provider: id,
                      callbackURL: `/${locale}/profile`,
                      errorCallbackURL: `/${locale}/profile`,
                    })
                  }
                >
                  {format(p.link, { provider: names[id] ?? id })}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>

      {!has('credential') && (
        <details className="add-password" open={Boolean(pwState && !pwState.ok)}>
          <summary>{p.addPassword}</summary>
          {pwState?.ok ? (
            <p className="form-ok">{p.passwordAdded}</p>
          ) : (
            <form action={pwAction} className="form">
              <p className="hint">{format(p.addPasswordHint, { email })}</p>
              <label>
                {p.password}
                <input type="password" name="password" required minLength={8} maxLength={128} autoComplete="new-password" />
              </label>
              <label>
                {p.confirmPassword}
                <input type="password" name="confirm" required minLength={8} maxLength={128} autoComplete="new-password" />
              </label>
              {errorText(pwState, m) && <p className="form-error">{errorText(pwState, m)}</p>}
              <button className="btn btn-primary" disabled={pwPending}>
                {p.addPasswordBtn}
              </button>
            </form>
          )}
        </details>
      )}
    </section>
  );
}
