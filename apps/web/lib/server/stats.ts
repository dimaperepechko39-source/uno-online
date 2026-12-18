import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db, dbReady, schema } from './db';

export interface UserStats {
  played: number;
  wins: number;
  losses: number;
  winRate: number;
  rating: number;
}

export interface RecentGame {
  id: string;
  finishedAt: Date;
  players: number;
  won: boolean;
  winnerNickname: string | null;
  cardsLeft: number | null;
  ratingDelta: number | null;
}

export async function getUserStats(userId: string): Promise<UserStats> {
  await dbReady();
  const [row] = await db
    .select({
      played: sql<number>`count(*)::int`,
      wins: sql<number>`count(*) filter (where ${schema.gamePlayers.isWinner})::int`,
    })
    .from(schema.gamePlayers)
    .innerJoin(schema.games, eq(schema.games.id, schema.gamePlayers.gameId))
    .where(and(eq(schema.gamePlayers.userId, userId), eq(schema.games.status, 'finished')));
  const played = row?.played ?? 0;
  const wins = row?.wins ?? 0;
  const [u] = await db.select({ rating: schema.users.rating }).from(schema.users).where(eq(schema.users.id, userId));
  return {
    played,
    wins,
    losses: played - wins,
    winRate: played ? Math.round((wins / played) * 100) : 0,
    rating: u?.rating ?? 1000,
  };
}

export async function getRecentGames(userId: string, limit = 10): Promise<RecentGame[]> {
  await dbReady();
  const mine = await db
    .select({
      id: schema.games.id,
      finishedAt: schema.games.finishedAt,
      winnerId: schema.games.winnerId,
      isWinner: schema.gamePlayers.isWinner,
      cardsLeft: schema.gamePlayers.cardsLeft,
      ratingDelta: schema.gamePlayers.ratingDelta,
    })
    .from(schema.gamePlayers)
    .innerJoin(schema.games, eq(schema.games.id, schema.gamePlayers.gameId))
    .where(and(eq(schema.gamePlayers.userId, userId), eq(schema.games.status, 'finished')))
    .orderBy(desc(schema.games.finishedAt))
    .limit(limit);
  if (!mine.length) return [];
  const ids = mine.map((g) => g.id);
  const counts = await db
    .select({ gameId: schema.gamePlayers.gameId, n: sql<number>`count(*)::int` })
    .from(schema.gamePlayers)
    .where(inArray(schema.gamePlayers.gameId, ids))
    .groupBy(schema.gamePlayers.gameId);
  const winnerIds = [...new Set(mine.map((g) => g.winnerId).filter((x): x is string => !!x))];
  const winners = winnerIds.length
    ? await db.select({ id: schema.users.id, nickname: schema.users.nickname }).from(schema.users).where(inArray(schema.users.id, winnerIds))
    : [];
  return mine.map((g) => ({
    id: g.id,
    finishedAt: g.finishedAt ?? new Date(0),
    players: counts.find((c) => c.gameId === g.id)?.n ?? 0,
    won: g.isWinner,
    winnerNickname: winners.find((w) => w.id === g.winnerId)?.nickname ?? null,
    cardsLeft: g.cardsLeft,
    ratingDelta: g.ratingDelta,
  }));
}

export interface PublicRoom {
  code: string;
  name: string;
  players: number;
  maxPlayers: number;
  ownerNickname: string;
}

export async function getPublicRooms(): Promise<PublicRoom[]> {
  await dbReady();
  const rows = await db
    .select({
      code: schema.rooms.code,
      name: schema.rooms.name,
      maxPlayers: schema.rooms.maxPlayers,
      ownerNickname: schema.users.nickname,
      players: sql<number>`(select count(*)::int from ${schema.roomPlayers} where ${schema.roomPlayers.roomId} = ${schema.rooms.id})`,
    })
    .from(schema.rooms)
    .innerJoin(schema.users, eq(schema.users.id, schema.rooms.ownerId))
    .where(and(eq(schema.rooms.isPublic, true), eq(schema.rooms.status, 'waiting')))
    .orderBy(desc(schema.rooms.updatedAt))
    .limit(30);
  return rows.filter((r) => r.players > 0 && r.players < r.maxPlayers);
}

export interface LeaderRow {
  id: string;
  nickname: string;
  image: string | null;
  rating: number;
  played: number;
  wins: number;
}

/** Top players by rating; only those with at least one finished online game. */
export async function getLeaderboard(limit = 100): Promise<LeaderRow[]> {
  await dbReady();
  const rows = await db
    .select({
      id: schema.users.id,
      nickname: schema.users.nickname,
      image: schema.users.image,
      rating: schema.users.rating,
      played: sql<number>`count(*)::int`,
      wins: sql<number>`count(*) filter (where ${schema.gamePlayers.isWinner})::int`,
    })
    .from(schema.users)
    .innerJoin(schema.gamePlayers, eq(schema.gamePlayers.userId, schema.users.id))
    .innerJoin(schema.games, eq(schema.games.id, schema.gamePlayers.gameId))
    .where(and(eq(schema.games.status, 'finished'), eq(schema.users.banned, false)))
    .groupBy(schema.users.id)
    .orderBy(desc(schema.users.rating), desc(sql`count(*)`))
    .limit(limit);
  return rows;
}
