import { eq } from 'drizzle-orm';
import { censor, compileFilter, DEFAULT_CHAT_FILTER, type ChatFilterSettings, type CompiledFilter } from '@/lib/chatFilter';
import { db, dbReady, schema } from './db';
import { SSO_CLIENT_ID, SSO_CLIENT_SECRET, SSO_INTERNAL_URL } from './env';

const KEY = 'chat:filter';

// Shared between the socket server and Next's server actions (separate module copies).
const g = globalThis as unknown as {
  unoChatFilter?: { settings: ChatFilterSettings; compiled: CompiledFilter; shared: boolean; checkedAt: number };
};

/** The shared list from web.if.ua (Адмінка → Чат-фільтр), or null when the portal can't be reached. */
async function fetchShared(): Promise<ChatFilterSettings | null> {
  if (!SSO_CLIENT_SECRET) return null;
  try {
    const res = await fetch(`${SSO_INTERNAL_URL}/api/sso/chat-filter`, {
      headers: { authorization: `Basic ${Buffer.from(`${encodeURIComponent(SSO_CLIENT_ID)}:${encodeURIComponent(SSO_CLIENT_SECRET)}`).toString('base64')}` },
      signal: AbortSignal.timeout(3000),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<ChatFilterSettings>;
    if (!Array.isArray(data.words) || !Array.isArray(data.allow)) return null;
    return { words: data.words, allow: data.allow, mode: data.mode === 'block' ? 'block' : 'mask' };
  } catch {
    return null;
  }
}

/**
 * The ban-word list: the shared one from web.if.ua (checked once a minute), or this game's own
 * saved list while the portal can't be reached.
 */
export async function getChatFilter(): Promise<ChatFilterSettings> {
  if (!g.unoChatFilter) {
    await dbReady();
    const [row] = await db.select().from(schema.systemSettings).where(eq(schema.systemSettings.key, KEY));
    const settings = { ...DEFAULT_CHAT_FILTER, ...((row?.value as Partial<ChatFilterSettings> | undefined) ?? {}) };
    g.unoChatFilter = { settings, compiled: compileFilter(settings), shared: false, checkedAt: 0 };
  }
  if (Date.now() - g.unoChatFilter.checkedAt > 60_000) {
    g.unoChatFilter.checkedAt = Date.now();
    const shared = await fetchShared();
    if (shared) g.unoChatFilter = { settings: shared, compiled: compileFilter(shared), shared: true, checkedAt: Date.now() };
  }
  return g.unoChatFilter.settings;
}

/** True when the list comes from the shared admin on web.if.ua. */
export async function chatFilterIsShared(): Promise<boolean> {
  await getChatFilter();
  return g.unoChatFilter!.shared;
}

export async function compiledChatFilter(): Promise<CompiledFilter> {
  await getChatFilter();
  return g.unoChatFilter!.compiled;
}

export async function saveChatFilter(settings: ChatFilterSettings): Promise<void> {
  await dbReady();
  const value = settings as unknown as object;
  await db
    .insert(schema.systemSettings)
    .values({ key: KEY, value, updatedAt: new Date() })
    .onConflictDoUpdate({ target: schema.systemSettings.key, set: { value, updatedAt: new Date() } });
  g.unoChatFilter = { settings, compiled: compileFilter(settings), shared: false, checkedAt: Date.now() };
}

/** True when the text contains a banned word (used for nicknames: always refused, never masked). */
export async function hasBannedWord(text: string): Promise<boolean> {
  return censor(text.replace(/[_.-]+/g, ' '), await compiledChatFilter()).found > 0 || censor(text, await compiledChatFilter()).found > 0;
}

/** Masks banned words with asterisks (room names and other short public texts). */
export async function maskBannedWords(text: string): Promise<string> {
  return censor(text, await compiledChatFilter()).text;
}
