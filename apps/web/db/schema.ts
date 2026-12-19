import { sql } from 'drizzle-orm';
import { boolean, index, integer, jsonb, pgTable, primaryKey, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

/**
 * Tables used by better-auth (users, user_sessions, auth_accounts, verifications)
 * plus our own columns on users. Property names are what better-auth expects;
 * column names are snake_case.
 */

export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey(),
    /** better-auth requires a display name; we keep it equal to the nickname. */
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    nickname: text('nickname').notNull(),
    role: text('role').notNull().default('user'),
    banned: boolean('banned').notNull().default(false),
    soundEnabled: boolean('sound_enabled').notNull().default(true),
    notificationsEnabled: boolean('notifications_enabled').notNull().default(true),
    /** Hide the player's own cards on screen (for streaming). */
    streamerMode: boolean('streamer_mode').notNull().default(false),
    /** Secret token in the personal OBS overlay link; null until generated. */
    overlayToken: text('overlay_token').unique(),
    /** Card back design the player chose: classic | fan | colors. */
    cardBack: text('card_back').notNull().default('classic'),
    /** Elo-style rating from online games. */
    rating: integer('rating').notNull().default(1000),
  },
  (t) => [uniqueIndex('users_nickname_lower_idx').on(sql`lower(${t.nickname})`)],
);

export const userSessions = pgTable(
  'user_sessions',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (t) => [index('user_sessions_user_idx').on(t.userId)],
);

/** One row per sign-in method: "credential" (email + password), "google", "twitch". */
export const authAccounts = pgTable(
  'auth_accounts',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('auth_accounts_user_idx').on(t.userId)],
);

/** Email confirmation and password reset tokens. */
export const verifications = pgTable(
  'verifications',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('verifications_identifier_idx').on(t.identifier)],
);

export type RoomStatus = 'waiting' | 'playing' | 'closed';

export const rooms = pgTable(
  'rooms',
  {
    id: text('id').primaryKey(),
    /** Short code people type to join, e.g. "K7M2QX". */
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    maxPlayers: integer('max_players').notNull().default(4),
    isPublic: boolean('is_public').notNull().default(false),
    status: text('status').$type<RoomStatus>().notNull().default('waiting'),
    currentGameId: text('current_game_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('rooms_status_idx').on(t.status, t.isPublic)],
);

export const roomPlayers = pgTable(
  'room_players',
  {
    roomId: text('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    ready: boolean('ready').notNull().default(false),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.roomId, t.userId] }), index('room_players_user_idx').on(t.userId)],
);

export type GameStatus = 'active' | 'finished' | 'aborted';

export const games = pgTable(
  'games',
  {
    id: text('id').primaryKey(),
    roomId: text('room_id').references(() => rooms.id, { onDelete: 'set null' }),
    status: text('status').$type<GameStatus>().notNull().default('active'),
    /** Full engine state, saved after every move so a game survives a server restart. */
    state: jsonb('state'),
    winnerId: text('winner_id').references(() => users.id, { onDelete: 'set null' }),
    winnerPoints: integer('winner_points'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [index('games_status_idx').on(t.status)],
);

export const gamePlayers = pgTable(
  'game_players',
  {
    gameId: text('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    seat: integer('seat').notNull(),
    cardsLeft: integer('cards_left'),
    isWinner: boolean('is_winner').notNull().default(false),
    /** Rating change from this game. */
    ratingDelta: integer('rating_delta'),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.userId] }), index('game_players_user_idx').on(t.userId)],
);

/** Every accepted move, for history and debugging. */
export const gameActions = pgTable(
  'game_actions',
  {
    id: serial('id').primaryKey(),
    gameId: text('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    userId: text('user_id'),
    action: jsonb('action').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('game_actions_game_idx').on(t.gameId, t.seq)],
);

/** Rule settings that admins can change (key/value). */
export const gameSettings = pgTable('game_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Site-wide settings, including secrets (stored encrypted). */
export const systemSettings = pgTable('system_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Audit log: every admin or moderator action. */
export const adminLogs = pgTable(
  'admin_logs',
  {
    id: serial('id').primaryKey(),
    adminId: text('admin_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    targetType: text('target_type'),
    targetId: text('target_id'),
    details: jsonb('details'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('admin_logs_created_idx').on(t.createdAt), index('admin_logs_target_idx').on(t.targetType, t.targetId)],
);

/** Unexpected errors in the game server, for the admin panel. */
export const gameErrors = pgTable(
  'game_errors',
  {
    id: serial('id').primaryKey(),
    gameId: text('game_id'),
    roomCode: text('room_code'),
    userId: text('user_id'),
    message: text('message').notNull(),
    details: jsonb('details'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('game_errors_created_idx').on(t.createdAt)],
);

/** Friend requests and friendships: one row per pair, from the one who asked. */
export const friendships = pgTable(
  'friendships',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    friendId: text('friend_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** pending | accepted */
    status: text('status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.friendId] }), index('friendships_friend_idx').on(t.friendId)],
);

/** The general chat on the home page. */
export const chatMessages = pgTable(
  'chat_messages',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /** Set when a moderator removes the message. */
    deletedBy: text('deleted_by'),
  },
  (t) => [index('chat_messages_created_idx').on(t.createdAt)],
);

export type User = typeof users.$inferSelect;
