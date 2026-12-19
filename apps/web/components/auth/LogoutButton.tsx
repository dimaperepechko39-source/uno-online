'use client';

import { authClient } from '@/lib/auth-client';

/** Signs out here and of the shared web.if.ua account, so every game signs out. */
export function LogoutButton({ locale, label, ssoUrl }: { locale: string; label: string; ssoUrl: string }) {
  return (
    <button
      type="button"
      className="link-button"
      onClick={async () => {
        await authClient.signOut();
        const back = `${window.location.origin}/${locale}`;
        window.location.href = `${ssoUrl}/api/sso/logout?redirect_uri=${encodeURIComponent(back)}`;
      }}
    >
      {label}
    </button>
  );
}
