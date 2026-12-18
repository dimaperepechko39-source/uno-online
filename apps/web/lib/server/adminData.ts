import { and, desc, eq, gte, ilike, inArray, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db, dbReady, schema } from './db';

const DAY = 24 * 60 * 60 * 1000;

export async function dashboardCounts() {
  await dbReady();
  const now = Date.now();
  const count = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;
  const n = sql<number>`count(*)::int`;
  const [users, active24, rooms, finished, regDay, regWeek, regMonth] = await Promise.all([
    count(db.select({ n }).from(schema.users).where(sql`${schema.users.email} not like '%@deleted.invalid'`)),
    count(
      db
        .select({ n: sql<number>`count(distinct ${schema.userSessions.userId})::int` })
        .from(schema.userSessions)
        .where(gte(schema.userSessions.updatedAt, new Date(now - DAY))),
    ),
    count(db.select({ n }).from(schema.rooms)),
    count(db.select({ n }).from(schema.games).where(eq(schema.games.status, 'finished'))),
    count(db.select({ n }).from(schema.users).where(gte(schema.users.createdAt, new Date(now - DAY)))),
    count(db.select({ n }).from(schema.users).where(gte(schema.users.createdAt, new Date(now - 7 * DAY)))),
    count(db.select({ n }).from(schema.users).where(gte(schema.users.createdAt, new Date(now - 30 * DAY)))),
  ]);
  return { users, active24, rooms, finished, regDay, regWeek, regMonth };
}

export const USERS_PAGE = 25;

export async function searchUsers(q: string, page: number) {
  await dbReady();
  const term = q.trim();
  const where = term
    ? or(ilike(schema.users.nickname, `%${term}%`), ilike(schema.users.email, `%${term}%`))
    : undefined;
  const rows = await db
    .select({
      id: schema.users.id,
      nickname: schema.users.nickname,
      email: schema.users.email,
      role: schema.users.role,
      banned: schema.users.banned,
      createdAt: schema.users.createdAt,
      image: schema.users.image,
    })
    .from(schema.users)
    .where(where)
    .orderBy(desc(schema.users.createdAt))
    .limit(USERS_PAGE + 1)
    .offset(page * USERS_PAGE);
  return { rows: rows.slice(0, USERS_PAGE), hasMore: rows.length > USERS_PAGE };
}

export async function userDetail(id: string) {
  await dbReady();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, id));
  if (!user) return null;
  const admins = alias(schema.users, 'admins');
  const [accounts, sessions, logs] = await Promise.all([
    db.select({ providerId: schema.authAccounts.providerId }).from(schema.authAccounts).where(eq(schema.authAccounts.userId, id)),
    db
      .select({
        createdAt: schema.userSessions.createdAt,
        updatedAt: schema.userSessions.updatedAt,
        ipAddress: schema.userSessions.ipAddress,
        userAgent: schema.userSessions.userAgent,
      })
      .from(schema.userSessions)
      .where(eq(schema.userSessions.userId, id))
      .orderBy(desc(schema.userSessions.createdAt))
      .limit(10),
    db
      .select({
        createdAt: schema.adminLogs.createdAt,
        action: schema.adminLogs.action,
        details: schema.adminLogs.details,
        admin: admins.nickname,
      })
      .from(schema.adminLogs)
      .leftJoin(admins, eq(admins.id, schema.adminLogs.adminId))
      .where(and(eq(schema.adminLogs.targetType, 'user'), eq(schema.adminLogs.targetId, id)))
      .orderBy(desc(schema.adminLogs.createdAt))
      .limit(20),
  ]);
  return { user, providers: accounts.map((a) => a.providerId), sessions, logs };
}

export async function matchHistory(limit = 30, userId?: string) {
  await dbReady();
  const winners = alias(schema.users, 'winners');
  const base = db
    .select({
      id: schema.games.id,
      status: schema.games.status,
      startedAt: schema.games.startedAt,
      finishedAt: schema.games.finishedAt,
      winnerPoints: schema.games.winnerPoints,
      winner: winners.nickname,
      room: schema.rooms.name,
      code: schema.rooms.code,
    })
    .from(schema.games)
    .leftJoin(winners, eq(winners.id, schema.games.winnerId))
    .leftJoin(schema.rooms, eq(schema.rooms.id, schema.games.roomId));
  const games = await (userId
    ? base
        .innerJoin(schema.gamePlayers, eq(schema.gamePlayers.gameId, schema.games.id))
        .where(eq(schema.gamePlayers.userId, userId))
    : base
  )
    .orderBy(desc(schema.games.startedAt))
    .limit(limit);
  if (!games.length) return [];
  const players = await db
    .select({ gameId: schema.gamePlayers.gameId, nickname: schema.users.nickname, cardsLeft: schema.gamePlayers.cardsLeft })
    .from(schema.gamePlayers)
    .innerJoin(schema.users, eq(schema.users.id, schema.gamePlayers.userId))
    .where(inArray(schema.gamePlayers.gameId, games.map((g) => g.id)));
  return games.map((g) => ({ ...g, players: players.filter((p) => p.gameId === g.id) }));
}

export async function recentErrors(limit = 30) {
  await dbReady();
  return db.select().from(schema.gameErrors).orderBy(desc(schema.gameErrors.createdAt)).limit(limit);
}

export async function auditLog(limit = 100) {
  await dbReady();
  return db
    .select({
      id: schema.adminLogs.id,
      createdAt: schema.adminLogs.createdAt,
      action: schema.adminLogs.action,
      targetType: schema.adminLogs.targetType,
      targetId: schema.adminLogs.targetId,
      details: schema.adminLogs.details,
      admin: schema.users.nickname,
    })
    .from(schema.adminLogs)
    .leftJoin(schema.users, eq(schema.users.id, schema.adminLogs.adminId))
    .orderBy(desc(schema.adminLogs.createdAt))
    .limit(limit);
}
