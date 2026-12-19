import { and, eq } from 'drizzle-orm';
import { getAuth, getProviders } from './auth';
import { db, dbReady, schema } from './db';

/** Twitch permission to post in the streamer's own chat on their behalf. */
export const TWITCH_CHAT_SCOPE = 'user:write:chat';

/** ready: can post; needScope: Twitch linked, permission not granted yet; null: no Twitch. */
export type TwitchChatStatus = 'ready' | 'needScope' | null;

async function twitchAccount(userId: string) {
  await dbReady();
  const [acc] = await db
    .select({ id: schema.authAccounts.id, accountId: schema.authAccounts.accountId, scope: schema.authAccounts.scope })
    .from(schema.authAccounts)
    .where(and(eq(schema.authAccounts.userId, userId), eq(schema.authAccounts.providerId, 'twitch')))
    .limit(1);
  return acc ?? null;
}

function hasScope(scope: string | null): boolean {
  return (scope ?? '').split(/[\s,]+/).includes(TWITCH_CHAT_SCOPE);
}

export async function twitchChatStatus(userId: string): Promise<TwitchChatStatus> {
  if (!(await getProviders()).twitch) return null;
  const acc = await twitchAccount(userId);
  if (!acc) return null;
  return hasScope(acc.scope) ? 'ready' : 'needScope';
}

export type TwitchSendError = 'TWITCH_NOT_LINKED' | 'TWITCH_SCOPE' | 'TWITCH_FAILED';

/** Posts one message to the user's own Twitch chat (Helix "Send Chat Message"). */
export async function sendToOwnTwitchChat(userId: string, message: string): Promise<{ ok: true } | { ok: false; error: TwitchSendError }> {
  const twitch = (await getProviders()).twitch;
  const acc = await twitchAccount(userId);
  if (!twitch || !acc) return { ok: false, error: 'TWITCH_NOT_LINKED' };
  if (!hasScope(acc.scope)) return { ok: false, error: 'TWITCH_SCOPE' };
  let token: string;
  try {
    // Refreshes the token when it has expired.
    const t = await (await getAuth()).api.getAccessToken({ body: { accountId: acc.id, userId } });
    token = t.accessToken;
  } catch {
    return { ok: false, error: 'TWITCH_SCOPE' };
  }
  // A later plain "Sign in with Twitch" gets a token without the chat scope, while
  // the stored scope list keeps it: ask Twitch what this token may really do.
  const check = await fetch('https://id.twitch.tv/oauth2/validate', { headers: { Authorization: `OAuth ${token}` } }).catch(() => null);
  const granted = check?.ok ? (((await check.json().catch(() => null)) as { scopes?: string[] } | null)?.scopes ?? []) : null;
  if (granted && !granted.includes(TWITCH_CHAT_SCOPE)) {
    await forgetScope(acc.id, acc.scope);
    return { ok: false, error: 'TWITCH_SCOPE' };
  }
  const res = await fetch('https://api.twitch.tv/helix/chat/messages', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Client-Id': twitch.clientId, 'Content-Type': 'application/json' },
    body: JSON.stringify({ broadcaster_id: acc.accountId, sender_id: acc.accountId, message: message.slice(0, 500) }),
  }).catch(() => null);
  if (!res) return { ok: false, error: 'TWITCH_FAILED' };
  if (res.status === 401 || res.status === 403) {
    await forgetScope(acc.id, acc.scope);
    return { ok: false, error: 'TWITCH_SCOPE' };
  }
  const body = (await res.json().catch(() => null)) as { data?: { is_sent?: boolean; drop_reason?: { message?: string } }[] } | null;
  if (!res.ok || !body?.data?.[0]?.is_sent) {
    console.warn('Twitch chat message not sent', res.status, body?.data?.[0]?.drop_reason?.message ?? '');
    return { ok: false, error: 'TWITCH_FAILED' };
  }
  return { ok: true };
}

/** The token cannot post in chat after all: show the "allow" button again. */
async function forgetScope(id: string, scope: string | null) {
  const rest = (scope ?? '')
    .split(/[\s,]+/)
    .filter((x) => x && x !== TWITCH_CHAT_SCOPE)
    .join(',');
  await db.update(schema.authAccounts).set({ scope: rest || null }).where(eq(schema.authAccounts.id, id));
}
