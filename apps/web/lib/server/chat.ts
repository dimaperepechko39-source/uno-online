import { desc, eq, sql } from 'drizzle-orm';
import type { ChatMessage } from '@/lib/realtime/protocol';
import { db, dbReady, schema } from './db';

export const CHAT_HISTORY = 50;

const author = {
  nickname: schema.users.nickname,
  image: schema.users.image,
  role: schema.users.role,
  rating: schema.users.rating,
  twitch: sql<boolean>`exists (select 1 from ${schema.authAccounts} where ${schema.authAccounts.userId} = ${schema.users.id} and ${schema.authAccounts.providerId} = 'twitch')`,
};

type Author = { nickname: string; image: string | null; role: string; rating: number; twitch: boolean | string };

export async function chatHistory(): Promise<ChatMessage[]> {
  await dbReady();
  const rows = await db
    .select({
      id: schema.chatMessages.id,
      userId: schema.chatMessages.userId,
      text: schema.chatMessages.text,
      createdAt: schema.chatMessages.createdAt,
      deletedBy: schema.chatMessages.deletedBy,
      ...author,
    })
    .from(schema.chatMessages)
    .innerJoin(schema.users, eq(schema.users.id, schema.chatMessages.userId))
    .orderBy(desc(schema.chatMessages.id))
    .limit(CHAT_HISTORY);
  return rows.reverse().map(toMessage);
}

function toMessage(r: Author & { id: number; userId: string; text: string; createdAt: Date; deletedBy: string | null }): ChatMessage {
  const deleted = Boolean(r.deletedBy);
  return {
    id: r.id,
    userId: r.userId,
    nickname: r.nickname,
    image: r.image,
    role: r.role === 'admin' || r.role === 'moderator' ? r.role : 'user',
    rating: r.rating,
    // PGlite and Postgres drivers may return the boolean as 't'/'f'.
    twitch: r.twitch === true || r.twitch === 't' || r.twitch === 'true',
    text: deleted ? '' : r.text,
    at: r.createdAt.getTime(),
    deleted,
  };
}

export async function addChatMessage(userId: string, text: string): Promise<ChatMessage> {
  const [who] = await db.select(author).from(schema.users).where(eq(schema.users.id, userId));
  const [row] = await db.insert(schema.chatMessages).values({ userId, text }).returning();
  return toMessage({ ...row!, ...who! });
}

export async function deleteChatMessage(id: number, moderatorId: string): Promise<boolean> {
  const rows = await db
    .update(schema.chatMessages)
    .set({ deletedBy: moderatorId })
    .where(eq(schema.chatMessages.id, id))
    .returning({ id: schema.chatMessages.id });
  return rows.length > 0;
}
