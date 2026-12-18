'use client';

import { authClient } from '@/lib/auth-client';

export function LinkProvider({ provider, label, locale }: { provider: 'google' | 'twitch'; label: string; locale: string }) {
  return (
    <button
      type="button"
      className="btn btn-small"
      onClick={() => authClient.linkSocial({ provider, callbackURL: `/${locale}/profile` })}
    >
      {label}
    </button>
  );
}
