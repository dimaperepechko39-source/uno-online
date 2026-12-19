'use client';

import { useEffect } from 'react';
import { authClient, SSO_HINT_COOKIE, SSO_PROVIDER } from '@/lib/auth-client';

const TRIED_KEY = 'sso-silent-tried';

function hasHint(): boolean {
  return document.cookie.split(/;\s*/).some((c) => c === `${SSO_HINT_COOKIE}=1`);
}

/**
 * Keeps this game in step with the shared web.if.ua account:
 * - signed in on web.if.ua (or another game) but not here: sign in silently, no clicks;
 * - signed out on web.if.ua: sign out here too.
 * web.if.ua sets a small marker cookie for all its subdomains while someone is signed in there.
 */
export function SsoSync({ signedIn, viaSso }: { signedIn: boolean; viaSso: boolean }) {
  useEffect(() => {
    const url = new URL(window.location.href);
    // A silent attempt that found nobody signed in comes back with ?error=...: tidy the address.
    if (url.searchParams.has('error') && !url.pathname.endsWith('/login') && !url.pathname.endsWith('/profile')) {
      url.searchParams.delete('error');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
    const hint = hasHint();
    if (!signedIn && hint) {
      // At most one silent attempt per 30 s in a tab: it can never loop.
      const last = Number(sessionStorage.getItem(TRIED_KEY) ?? 0);
      if (Date.now() - last < 30_000) return;
      sessionStorage.setItem(TRIED_KEY, String(Date.now()));
      const here = url.pathname + url.search + url.hash;
      void authClient.signIn.social({
        provider: SSO_PROVIDER,
        callbackURL: here,
        errorCallbackURL: here,
        additionalParams: { prompt: 'none' },
      });
    } else if (signedIn && viaSso && !hint) {
      void authClient.signOut().then(() => window.location.reload());
    }
  }, [signedIn, viaSso]);
  return null;
}
