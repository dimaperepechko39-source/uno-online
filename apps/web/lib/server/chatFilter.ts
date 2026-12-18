import { eq } from 'drizzle-orm';
import { compileFilter, DEFAULT_CHAT_FILTER, type ChatFilterSettings, type CompiledFilter } from '@/lib/chatFilter';
import { db, dbReady, schema } from './db';

const KEY = 'chat:filter';

// Shared between the socket server and Next's server actions (separate module copies).
const g = globalThis as unknown as { unoChatFilter?: { settings: ChatFilterSettings; compiled: CompiledFilter } };

export async function getChatFilter(): Promise<ChatFilterSettings> {
  if (!g.unoChatFilter) {
    await dbReady();
    const [row] = await db.select().from(schema.systemSettings).where(eq(schema.systemSettings.key, KEY));
    const settings = { ...DEFAULT_CHAT_FILTER, ...((row?.value as Partial<ChatFilterSettings> | undefined) ?? {}) };
    g.unoChatFilter = { settings, compiled: compileFilter(settings) };
  }
  return g.unoChatFilter.settings;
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
  g.unoChatFilter = { settings, compiled: compileFilter(settings) };
}
