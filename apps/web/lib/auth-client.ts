'use client';

import { createAuthClient } from 'better-auth/react';
import { inferAdditionalFields } from 'better-auth/client/plugins';

export const authClient = createAuthClient({
  plugins: [
    inferAdditionalFields({
      user: {
        nickname: { type: 'string', required: false },
      },
    }),
  ],
});

/** Provider id of the shared web.if.ua account (see lib/server/sso.ts). */
export const SSO_PROVIDER = 'webifua';

/** Name of the marker cookie web.if.ua sets while someone is signed in there. */
export const SSO_HINT_COOKIE = 'webifua_auth';
