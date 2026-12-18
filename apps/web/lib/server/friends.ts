import { and, eq, or, sql } from 'drizzle-orm';
import { db, dbReady, schema } from './db';
import { roomManager } from './rooms';

export const MAX_FRIENDS = 200;

export interface FriendEntry {
  id: string;
  nickname: string;
  image: string | null;
  rating: number;
  online: boolean;
  roomCode: string | null;
  playing: boolean;
}

export interface FriendsView {
  friends: FriendEntry[];
  incoming: FriendEntry[];
  outgoing: FriendEntry[];
}

/** Relation between two players, as seen by `me`. */
export type Relation = 'none' | 'friends' | 'sent' | 'received';

export async function relation(me: string, other: string): Promise<Relation> {
  await dbReady();
  const rows = await db
    .select()
    .from(schema.friendships)
    .where(
      or(
        and(eq(schema.friendships.userId, me), eq(schema.friendships.friendId, other)),
        and(eq(schema.friendships.userId, other), eq(schema.friendships.friendId, me)),
      ),
    );
  if (rows.some((r) => r.status === 'accepted')) return 'friends';
  if (rows.some((r) => r.userId === me)) return 'sent';
  if (rows.some((r) => r.userId === other)) return 'received';
  return 'none';
}

export async function getFriends(me: string): Promise<FriendsView> {
  await dbReady();
  const rows = await db
    .select({
      userId: schema.friendships.userId,
      friendId: schema.friendships.friendId,
      status: schema.friendships.status,
      id: schema.users.id,
      nickname: schema.users.nickname,
      image: schema.users.image,
      rating: schema.users.rating,
    })
    .from(schema.friendships)
    .innerJoin(
      schema.users,
      sql`${schema.users.id} = case when ${schema.friendships.userId} = ${me} then ${schema.friendships.friendId} else ${schema.friendships.userId} end`,
    )
    .where(or(eq(schema.friendships.userId, me), eq(schema.friendships.friendId, me)));
  const manager = roomManager();
  const entry = (r: (typeof rows)[number]): FriendEntry => {
    const p = manager?.presence(r.id) ?? { online: false, roomCode: null, playing: false };
    return { id: r.id, nickname: r.nickname, image: r.image, rating: r.rating, ...p };
  };
  const byName = (a: FriendEntry, b: FriendEntry) =>
    Number(b.online) - Number(a.online) || a.nickname.localeCompare(b.nickname);
  return {
    friends: rows.filter((r) => r.status === 'accepted').map(entry).sort(byName),
    incoming: rows.filter((r) => r.status === 'pending' && r.friendId === me).map(entry).sort(byName),
    outgoing: rows.filter((r) => r.status === 'pending' && r.userId === me).map(entry).sort(byName),
  };
}

export type FriendError = 'NOT_FOUND' | 'SELF' | 'ALREADY' | 'LIMIT';

/** Sends a request; if the other player already asked us, it becomes a friendship. */
export async function requestFriend(me: string, otherId: string): Promise<FriendError | null> {
  await dbReady();
  if (me === otherId) return 'SELF';
  const [other] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, otherId));
  if (!other) return 'NOT_FOUND';
  const rel = await relation(me, otherId);
  if (rel === 'friends' || rel === 'sent') return 'ALREADY';
  if (rel === 'received') {
    await acceptFriend(me, otherId);
    return null;
  }
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.friendships)
    .where(or(eq(schema.friendships.userId, me), eq(schema.friendships.friendId, me)));
  if (n >= MAX_FRIENDS) return 'LIMIT';
  await db.insert(schema.friendships).values({ userId: me, friendId: otherId }).onConflictDoNothing();
  return null;
}

export async function acceptFriend(me: string, requesterId: string) {
  await db
    .update(schema.friendships)
    .set({ status: 'accepted' })
    .where(and(eq(schema.friendships.userId, requesterId), eq(schema.friendships.friendId, me)));
}

/** Declines, cancels or removes: whatever links the two players goes away. */
export async function removeFriend(me: string, otherId: string) {
  await db
    .delete(schema.friendships)
    .where(
      or(
        and(eq(schema.friendships.userId, me), eq(schema.friendships.friendId, otherId)),
        and(eq(schema.friendships.userId, otherId), eq(schema.friendships.friendId, me)),
      ),
    );
}

export async function findByNickname(nickname: string) {
  await dbReady();
  const [u] = await db
    .select({ id: schema.users.id, nickname: schema.users.nickname })
    .from(schema.users)
    .where(sql`lower(${schema.users.nickname}) = lower(${nickname.trim()})`)
    .limit(1);
  return u ?? null;
}
