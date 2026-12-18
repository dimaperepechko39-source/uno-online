import { desc, eq } from 'drizzle-orm';
import type { ChatMessage } from '@/lib/realtime/protocol';
import { db, dbReady, schema } from './db';

export const CHAT_HISTORY = 50;

export async function chatHistory(): Promise<ChatMessage[]> {
  await dbReady();
  const rows = await db
    .select({
      id: schema.chatMessages.id,
      userId: schema.chatMessages.userId,
      text: schema.chatMessages.text,
      createdAt: schema.chatMessages.createdAt,
      deletedBy: schema.chatMessages.deletedBy,
      nickname: schema.users.nickname,
      image: schema.users.image,
    })
    .from(schema.chatMessages)
    .innerJoin(schema.users, eq(schema.users.id, schema.chatMessages.userId))
    .orderBy(desc(schema.chatMessages.id))
    .limit(CHAT_HISTORY);
  return rows.reverse().map(toMessage);
}

function toMessage(r: {
  id: number;
  userId: string;
  text: string;
  createdAt: Date;
  deletedBy: string | null;
  nickname: string;
  image: string | null;
}): ChatMessage {
  const deleted = Boolean(r.deletedBy);
  return { id: r.id, userId: r.userId, nickname: r.nickname, image: r.image, text: deleted ? '' : r.text, at: r.createdAt.getTime(), deleted };
}

export async function addChatMessage(user: { id: string; nickname: string; image: string | null }, text: string): Promise<ChatMessage> {
  const [row] = await db.insert(schema.chatMessages).values({ userId: user.id, text }).returning();
  return toMessage({ ...row!, nickname: user.nickname, image: user.image });
}

export async function deleteChatMessage(id: number, moderatorId: string): Promise<boolean> {
  const rows = await db
    .update(schema.chatMessages)
    .set({ deletedBy: moderatorId })
    .where(eq(schema.chatMessages.id, id))
    .returning({ id: schema.chatMessages.id });
  return rows.length > 0;
}
