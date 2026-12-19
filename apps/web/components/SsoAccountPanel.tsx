'use client';

import { useActionState } from 'react';
import { unlinkProvider } from '@/app/[locale]/profile/actions';
import { authClient } from '@/lib/auth-client';
import { authErrorText } from '@/lib/authErrors';
import type { Messages } from '@/lib/i18n';

/**
 * Sign-in now lives in the shared web.if.ua account. Here: a link to it, and Twitch,
 * which this game still connects itself because the lobby posts invites to the streamer's chat.
 */
export function SsoAccountPanel({
  m,
  locale,
  email,
  accountUrl,
  twitchAvailable,
  twitchAccountId,
  linkError,
}: {
  m: Messages;
  locale: string;
  email: string;
  accountUrl: string;
  twitchAvailable: boolean;
  twitchAccountId: string | null;
  linkError: string | null;
}) {
  const p = m.profile;
  const [state, unlink, pending] = useActionState(unlinkProvider, null);
  const error = linkError ?? (state && !state.ok ? state.error : null);
  const errorText = error ? ((p.errors as Record<string, string>)[error] ?? authErrorText({ code: error }, m.auth.errors)) : null;
  return (
    <section className="panel">
      <h2>{p.ssoAccount}</h2>
      <p className="hint">{p.ssoAccountNote}</p>
      <p className="muted">{email}</p>
      {errorText && <p className="form-error">{errorText}</p>}
      <p>
        <a className="btn btn-small" href={accountUrl}>
          {p.ssoManage}
        </a>
      </p>
      {(twitchAvailable || twitchAccountId) && (
        <>
          <h3>{p.twitchChatTitle}</h3>
          <p className="hint">{p.twitchChatNote}</p>
          <ul className="signin-methods">
            <li className={twitchAccountId ? 'on' : ''}>
              <span className="signin-icon signin-twitch" aria-hidden="true" />
              <span className="signin-name">
                Twitch{twitchAccountId && <span className="signin-check"> ✓</span>}
              </span>
              {twitchAccountId ? (
                <form action={unlink} className="inline-form">
                  <input type="hidden" name="accountId" value={twitchAccountId} />
                  <button className="btn btn-small btn-ghost" disabled={pending}>
                    {p.unlink}
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() =>
                    authClient.linkSocial({ provider: 'twitch', callbackURL: `/${locale}/profile`, errorCallbackURL: `/${locale}/profile` })
                  }
                >
                  {p.link.replace('{provider}', 'Twitch')}
                </button>
              )}
            </li>
          </ul>
        </>
      )}
    </section>
  );
}
