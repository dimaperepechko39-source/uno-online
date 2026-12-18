import { randomBytes, randomUUID } from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { ratingChanges } from '@/lib/rating';
import type { Server } from 'socket.io';
import {
  applyAction,
  createGame,
  getPlayerView,
  type GameAction,
  type GameEvent,
  type GameState,
} from '@uno/engine';
import { db, schema } from '@/lib/server/db';
import { maskBannedWords } from '@/lib/server/chatFilter';
import { gameSettingsSync, getGameSettings } from '@/lib/server/settings';
import {
  MAX_ROOM_PLAYERS,
  ROOM_CODE_LENGTH,
  type ClientAction,
  type ClientToServer,
  type CreateRoomInput,
  type DemoUpdate,
  type GameSnapshot,
  type PlayerInfo,
  type RoomError,
  type RoomSnapshot,
  type ServerToClient,
  type ServerToOverlay,
} from '@/lib/realtime/protocol';

type IO = Server<ClientToServer, ServerToClient>;

interface Member {
  ready: boolean;
  joinedAt: number;
}

interface LiveGame {
  id: string;
  state: GameState;
  deadline: number | null;
  timer: NodeJS.Timeout | null;
  /** Saves run one after another so the database sees moves in order. */
  saving: Promise<unknown>;
}

interface Room {
  id: string;
  code: string;
  name: string;
  ownerId: string;
  maxPlayers: number;
  isPublic: boolean;
  status: 'waiting' | 'playing';
  members: Map<string, Member>;
  game: LiveGame | null;
}

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: RoomError | string };

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I

function newCode(): string {
  const bytes = randomBytes(ROOM_CODE_LENGTH);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

export function roomChannel(code: string) {
  return `room:${code}`;
}

export function userChannel(userId: string) {
  return `user:${userId}`;
}

export function overlayChannel(userId: string) {
  return `overlay:${userId}`;
}

/**
 * Keeps rooms and running games in memory and mirrors every change to the database.
 * All game rules run here through the engine; clients only send intentions.
 */
export class RoomManager {
  private rooms = new Map<string, Room>();
  private loading = new Map<string, Promise<Room | null>>();
  private profiles = new Map<string, PlayerInfo>();
  /** How many connected sockets each user has. */
  private online = new Map<string, number>();

  constructor(
    private io: IO,
    private overlay: import('socket.io').Namespace<object, ServerToOverlay>,
  ) {}

  // ---------- presence & profiles ----------

  setProfile(info: PlayerInfo) {
    this.profiles.set(info.id, info);
  }

  connected(userId: string) {
    this.online.set(userId, (this.online.get(userId) ?? 0) + 1);
    this.broadcastRoomsOf(userId);
    // A paused game (everybody had left) starts ticking again.
    for (const room of this.rooms.values()) {
      if (room.status === 'playing' && room.game && !room.game.timer && room.members.has(userId)) {
        this.restartTimer(room);
        this.emitGame(room);
      }
    }
  }

  disconnected(userId: string) {
    const n = (this.online.get(userId) ?? 1) - 1;
    if (n <= 0) this.online.delete(userId);
    else this.online.set(userId, n);
    this.broadcastRoomsOf(userId);
    if (n <= 0) {
      for (const room of this.rooms.values()) {
        if (room.status === 'playing' && room.game && room.members.has(userId) && !this.anyoneOnline(room)) {
          this.clearTimer(room.game);
          room.game.deadline = null;
        }
      }
    }
  }

  private anyoneOnline(room: Room): boolean {
    return room.game ? room.game.state.players.some((p) => this.online.has(p.id)) : false;
  }

  private broadcastRoomsOf(userId: string) {
    for (const room of this.rooms.values()) if (room.members.has(userId)) this.emitRoom(room);
  }

  private async profilesFor(ids: string[]): Promise<void> {
    const missing = ids.filter((id) => !this.profiles.has(id));
    if (!missing.length) return;
    const rows = await db
      .select({ id: schema.users.id, nickname: schema.users.nickname, image: schema.users.image })
      .from(schema.users)
      .where(inArray(schema.users.id, missing));
    for (const r of rows) this.profiles.set(r.id, r);
  }

  /** Name and avatar as the game server knows them (for chat). */
  profileOf(id: string): PlayerInfo {
    return this.profile(id);
  }

  private profile(id: string): PlayerInfo {
    return this.profiles.get(id) ?? { id, nickname: '?', image: null };
  }

  // ---------- loading & recovery ----------

  /** Loads rooms that were mid-game when the server stopped, and restarts their timers. */
  async restore(): Promise<void> {
    const rows = await db.select({ code: schema.rooms.code }).from(schema.rooms).where(eq(schema.rooms.status, 'playing'));
    for (const { code } of rows) {
      const room = await this.getRoom(code);
      if (room?.game && room.game.state.phase !== 'finished') this.restartTimer(room);
    }
    if (rows.length) console.log(`[game] restored ${rows.length} running game(s)`);
  }

  private async getRoom(code: string): Promise<Room | null> {
    const key = code.toUpperCase();
    const cached = this.rooms.get(key);
    if (cached) return cached;
    let pending = this.loading.get(key);
    if (!pending) {
      pending = this.loadRoom(key).finally(() => this.loading.delete(key));
      this.loading.set(key, pending);
    }
    return pending;
  }

  private async loadRoom(code: string): Promise<Room | null> {
    const [row] = await db.select().from(schema.rooms).where(eq(schema.rooms.code, code)).limit(1);
    if (!row || row.status === 'closed') return null;
    const members = await db.select().from(schema.roomPlayers).where(eq(schema.roomPlayers.roomId, row.id));
    const room: Room = {
      id: row.id,
      code: row.code,
      name: row.name,
      ownerId: row.ownerId,
      maxPlayers: row.maxPlayers,
      isPublic: row.isPublic,
      status: row.status === 'playing' ? 'playing' : 'waiting',
      members: new Map(members.map((m) => [m.userId, { ready: m.ready, joinedAt: m.joinedAt.getTime() }])),
      game: null,
    };
    if (row.currentGameId) {
      const [g] = await db.select().from(schema.games).where(eq(schema.games.id, row.currentGameId)).limit(1);
      if (g?.state && (g.status === 'active' || g.status === 'finished')) {
        room.game = { id: g.id, state: g.state as GameState, deadline: null, timer: null, saving: Promise.resolve() };
      }
    }
    if (room.status === 'playing' && (!room.game || room.game.state.phase === 'finished')) room.status = 'waiting';
    await this.profilesFor([...room.members.keys()]);
    this.rooms.set(code, room);
    return room;
  }

  // ---------- snapshots ----------

  snapshot(room: Room): RoomSnapshot {
    const players = [...room.members.entries()]
      .sort((a, b) => a[1].joinedAt - b[1].joinedAt)
      .map(([id, m]) => ({ ...this.profile(id), ready: m.ready, online: this.online.has(id) }));
    return {
      code: room.code,
      name: room.name,
      ownerId: room.ownerId,
      maxPlayers: room.maxPlayers,
      minPlayers: gameSettingsSync().minPlayers,
      isPublic: room.isPublic,
      status: room.status,
      players,
    };
  }

  private gameSnapshot(room: Room, viewerId: string, hideHand = false): GameSnapshot | null {
    const game = room.game;
    if (!game || !game.state.players.some((p) => p.id === viewerId)) return null;
    const view = getPlayerView(game.state, viewerId);
    if (hideHand) {
      view.hand = [];
      view.playableCardIds = [];
      view.drawnCardId = null;
    }
    return {
      gameId: game.id,
      view,
      players: game.state.players.map((p) => this.profile(p.id)),
      deadline: game.deadline,
      serverNow: Date.now(),
    };
  }

  private emitRoom(room: Room) {
    const snap = this.snapshot(room);
    this.io.to(roomChannel(room.code)).emit('room:state', snap);
    // Streamers' OBS overlays show the lobby with the room code.
    for (const id of room.members.keys()) this.overlay.to(overlayChannel(id)).emit('overlay:room', snap);
  }

  /** The room an overlay that just connected should show (waiting rooms first). */
  overlayRoomFor(userId: string): RoomSnapshot | null {
    let best: Room | null = null;
    for (const room of this.rooms.values()) {
      if (!room.members.has(userId)) continue;
      if (!best || room.status === 'playing') best = room;
    }
    return best ? this.snapshot(best) : null;
  }

  /** Every player gets their own view; their OBS overlay gets it without the hand. */
  private emitGame(room: Room, events: GameEvent[] = []) {
    if (!room.game) return;
    for (const p of room.game.state.players) {
      const snap = this.gameSnapshot(room, p.id);
      this.io.to(userChannel(p.id)).except([]).emit('game:state', snap);
      if (events.length) this.io.to(userChannel(p.id)).emit('game:events', events);
      this.overlay.to(overlayChannel(p.id)).emit('overlay:state', this.gameSnapshot(room, p.id, true));
      if (events.length) this.overlay.to(overlayChannel(p.id)).emit('game:events', events);
    }
  }

  // ---------- presence (friends list) ----------

  /** Whether the player is connected, and the room they sit in (if any). */
  presence(userId: string): { online: boolean; roomCode: string | null; playing: boolean } {
    for (const room of this.rooms.values()) {
      if (room.members.has(userId)) return { online: this.online.has(userId), roomCode: room.code, playing: room.status === 'playing' };
    }
    return { online: this.online.has(userId), roomCode: null, playing: false };
  }

  // ---------- demo vs bots on the OBS overlay ----------

  private demos = new Map<string, { snap: GameSnapshot; at: number }>();

  /** True while the player sits in an online game: that one wins over the demo. */
  private inOnlineGame(userId: string): boolean {
    for (const room of this.rooms.values()) {
      if (room.status === 'playing' && room.game?.state.players.some((p) => p.id === userId)) return true;
    }
    return false;
  }

  /**
   * The demo runs in the browser, so its table comes from the player. It only
   * ever reaches that player's own overlay, and the hand is cleared again here.
   */
  relayDemo(userId: string, update: DemoUpdate | null) {
    if (!update) {
      if (this.demos.delete(userId) && !this.inOnlineGame(userId)) this.overlay.to(overlayChannel(userId)).emit('overlay:state', null);
      return;
    }
    const s = update.snapshot;
    if (!s || typeof s.gameId !== 'string' || s.gameId.length > 64 || !s.view || !Array.isArray(s.players)) return;
    if (s.players.length > MAX_ROOM_PLAYERS || JSON.stringify(update).length > 64_000) return;
    if (this.inOnlineGame(userId)) return;
    const me = this.profile(userId);
    const view = { ...s.view, viewerId: s.view.viewerId, hand: [], playableCardIds: [], drawnCardId: null };
    const snap: GameSnapshot = {
      gameId: s.gameId,
      view,
      players: s.players.map((p) =>
        p.id === view.viewerId
          ? { id: view.viewerId, nickname: me.nickname, image: me.image }
          : { id: String(p.id).slice(0, 40), nickname: String(p.nickname).slice(0, 40), image: null },
      ),
      deadline: typeof s.msLeft === 'number' && s.msLeft > 0 ? Date.now() + Math.min(s.msLeft, 600_000) : null,
      serverNow: Date.now(),
    };
    this.demos.set(userId, { snap, at: Date.now() });
    this.overlay.to(overlayChannel(userId)).emit('overlay:state', snap);
    const events = Array.isArray(update.events) ? update.events.slice(0, 50) : [];
    if (events.length) this.overlay.to(overlayChannel(userId)).emit('game:events', events);
  }

  /** Current game for an overlay that just connected. */
  overlayStateFor(userId: string): GameSnapshot | null {
    let best: Room | null = null;
    for (const room of this.rooms.values()) {
      if (!room.game || !room.game.state.players.some((p) => p.id === userId)) continue;
      if (!best || room.status === 'playing') best = room;
    }
    if (best) return this.gameSnapshot(best, userId, true);
    const demo = this.demos.get(userId);
    // A demo left open for long is not shown to a fresh overlay.
    if (demo && Date.now() - demo.at < 30 * 60_000) return { ...demo.snap, serverNow: Date.now() };
    return null;
  }

  // ---------- room actions ----------

  async create(userId: string, input: CreateRoomInput, staff = false): Promise<Result<{ code: string }>> {
    const settings = await getGameSettings();
    if (settings.maintenance && !staff) return { ok: false, error: 'MAINTENANCE' };
    const name = await maskBannedWords(String(input?.name ?? '').trim().slice(0, 40));
    const maxPlayers = Math.round(Number(input?.maxPlayers));
    if (!name || !(maxPlayers >= settings.minPlayers && maxPlayers <= settings.maxPlayers)) return { ok: false, error: 'BAD_REQUEST' };
    const isPublic = Boolean(input.isPublic);
    if ((isPublic && !settings.allowPublicRooms) || (!isPublic && !settings.allowPrivateRooms)) return { ok: false, error: 'ROOM_TYPE_DISABLED' };
    const id = randomUUID();
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = newCode();
      try {
        await db.insert(schema.rooms).values({ id, code, name, ownerId: userId, maxPlayers, isPublic });
        await db.insert(schema.roomPlayers).values({ roomId: id, userId });
        return { ok: true, code };
      } catch (e) {
        if (attempt === 4) throw e; // code collision is the only expected failure
      }
    }
    return { ok: false, error: 'BAD_REQUEST' };
  }

  async join(userId: string, code: string, staff = false): Promise<Result<{ room: Room }>> {
    if (typeof code !== 'string' || !/^[A-Za-z0-9]{4,12}$/.test(code)) return { ok: false, error: 'ROOM_NOT_FOUND' };
    const room = await this.getRoom(code);
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };
    if (!room.members.has(userId)) {
      if (gameSettingsSync().maintenance && !staff) return { ok: false, error: 'MAINTENANCE' };
      if (room.status === 'playing') return { ok: false, error: 'GAME_IN_PROGRESS' };
      if (room.members.size >= room.maxPlayers) return { ok: false, error: 'ROOM_FULL' };
      const joinedAt = Date.now();
      room.members.set(userId, { ready: false, joinedAt });
      await db.insert(schema.roomPlayers).values({ roomId: room.id, userId, joinedAt: new Date(joinedAt) }).onConflictDoNothing();
      await this.touch(room);
    }
    await this.profilesFor([userId]);
    return { ok: true, room };
  }

  /** Sends the room and, if any, the game to one player who (re)joined. */
  sendState(room: Room, userId: string) {
    this.emitRoom(room);
    this.io.to(userChannel(userId)).emit('game:state', this.gameSnapshot(room, userId));
  }

  async leave(userId: string, code: string): Promise<Result> {
    const room = await this.getRoom(code);
    if (!room || !room.members.has(userId)) return { ok: false, error: 'NOT_IN_ROOM' };
    if (room.status === 'playing') return { ok: false, error: 'GAME_IN_PROGRESS' };
    await this.removeMember(room, userId);
    return { ok: true };
  }

  private async removeMember(room: Room, userId: string) {
    room.members.delete(userId);
    this.overlay.to(overlayChannel(userId)).emit('overlay:room', null);
    await db.delete(schema.roomPlayers).where(and(eq(schema.roomPlayers.roomId, room.id), eq(schema.roomPlayers.userId, userId)));
    if (room.members.size === 0) {
      // Nobody left: close the room.
      this.rooms.delete(room.code);
      await db.update(schema.rooms).set({ status: 'closed', updatedAt: new Date() }).where(eq(schema.rooms.id, room.id));
      return;
    }
    if (room.ownerId === userId) {
      const next = [...room.members.entries()].sort((a, b) => a[1].joinedAt - b[1].joinedAt)[0]![0];
      room.ownerId = next;
      room.members.get(next)!.ready = false;
      await db.update(schema.rooms).set({ ownerId: next, updatedAt: new Date() }).where(eq(schema.rooms.id, room.id));
    }
    this.emitRoom(room);
  }

  async setReady(userId: string, code: string, ready: boolean) {
    const room = await this.getRoom(code);
    const member = room?.members.get(userId);
    if (!room || !member || room.status !== 'waiting') return;
    member.ready = Boolean(ready);
    await db
      .update(schema.roomPlayers)
      .set({ ready: member.ready })
      .where(and(eq(schema.roomPlayers.roomId, room.id), eq(schema.roomPlayers.userId, userId)));
    this.emitRoom(room);
  }

  async kick(ownerId: string, code: string, targetId: string): Promise<Result> {
    const room = await this.getRoom(code);
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };
    if (room.ownerId !== ownerId) return { ok: false, error: 'NOT_OWNER' };
    if (room.status !== 'waiting' || targetId === ownerId || !room.members.has(targetId)) return { ok: false, error: 'BAD_REQUEST' };
    await this.removeMember(room, targetId);
    this.io.to(userChannel(targetId)).emit('room:kicked');
    const sockets = await this.io.in(userChannel(targetId)).fetchSockets();
    for (const s of sockets) s.leave(roomChannel(room.code));
    return { ok: true };
  }

  async start(userId: string, code: string): Promise<Result> {
    const room = await this.getRoom(code);
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };
    if (room.ownerId !== userId) return { ok: false, error: 'NOT_OWNER' };
    if (room.status !== 'waiting') return { ok: false, error: 'GAME_IN_PROGRESS' };
    const settings = await getGameSettings();
    if (room.members.size < settings.minPlayers) return { ok: false, error: 'NOT_ENOUGH_PLAYERS' };
    const seated = [...room.members.entries()].sort((a, b) => a[1].joinedAt - b[1].joinedAt);
    if (seated.some(([id, m]) => id !== room.ownerId && !m.ready)) return { ok: false, error: 'NOT_READY' };

    const playerIds = seated.map(([id]) => id);
    const state = createGame({
      playerIds,
      config: { initialHandSize: settings.initialHandSize, unoPenalty: settings.unoPenalty },
    });
    const gameId = randomUUID();
    await db.insert(schema.games).values({ id: gameId, roomId: room.id, state });
    await db.insert(schema.gamePlayers).values(playerIds.map((id, seat) => ({ gameId, userId: id, seat })));
    room.status = 'playing';
    room.game = { id: gameId, state, deadline: null, timer: null, saving: Promise.resolve() };
    for (const m of room.members.values()) m.ready = false;
    await db.update(schema.rooms).set({ status: 'playing', currentGameId: gameId, updatedAt: new Date() }).where(eq(schema.rooms.id, room.id));
    await db.update(schema.roomPlayers).set({ ready: false }).where(eq(schema.roomPlayers.roomId, room.id));
    this.restartTimer(room);
    this.emitRoom(room);
    this.emitGame(room);
    return { ok: true };
  }

  // ---------- moves ----------

  async act(userId: string, code: string, action: ClientAction, seq: number | undefined): Promise<Result> {
    const room = await this.getRoom(code);
    if (!room?.game || room.status !== 'playing') return { ok: false, error: 'GAME_ERROR' };
    if (!room.game.state.players.some((p) => p.id === userId)) return { ok: false, error: 'NOT_IN_ROOM' };
    if (!action || typeof action !== 'object' || action.type === 'timeout') return { ok: false, error: 'BAD_REQUEST' };
    return this.apply(room, { ...action, playerId: userId } as GameAction, typeof seq === 'number' ? seq : undefined);
  }

  private apply(room: Room, action: GameAction, expectedSeq?: number): Result {
    const game = room.game!;
    const before = game.state;
    const result = applyAction(before, action, { expectedSeq });
    if (!result.ok) return { ok: false, error: result.error };
    game.state = result.state;
    const turnChanged =
      before.currentPlayerIndex !== result.state.currentPlayerIndex || before.phase !== result.state.phase || action.type === 'timeout';
    const state = result.state;
    game.saving = game.saving
      .then(async () => {
        await db.insert(schema.gameActions).values({ gameId: game.id, seq: state.seq, userId: action.playerId, action });
        await db.update(schema.games).set({ state }).where(eq(schema.games.id, game.id));
      })
      .catch((e) => this.recordError('save failed', { gameId: game.id, roomCode: room.code, error: String(e) }));

    if (state.phase === 'finished') {
      this.clearTimer(game);
      void this.finish(room);
    } else if (turnChanged) {
      this.restartTimer(room);
    }
    this.emitGame(room, result.events);
    if (state.phase === 'finished') this.emitRoom(room);
    return { ok: true };
  }

  private async finish(room: Room) {
    const game = room.game!;
    const state = game.state;
    room.status = 'waiting';
    game.deadline = null;
    await game.saving;
    await db
      .update(schema.games)
      .set({ status: 'finished', winnerId: state.winnerId, winnerPoints: state.winnerPoints, finishedAt: new Date(), state })
      .where(eq(schema.games.id, game.id));
    const ids = state.players.map((p) => p.id);
    const rows = await db.select({ id: schema.users.id, rating: schema.users.rating }).from(schema.users).where(inArray(schema.users.id, ids));
    const deltas = state.winnerId
      ? ratingChanges(new Map(rows.map((r) => [r.id, r.rating])), state.winnerId)
      : new Map<string, number>();
    for (const p of state.players) {
      const delta = deltas.get(p.id) ?? 0;
      await db
        .update(schema.gamePlayers)
        .set({ cardsLeft: p.hand.length, isWinner: p.id === state.winnerId, ratingDelta: delta })
        .where(and(eq(schema.gamePlayers.gameId, game.id), eq(schema.gamePlayers.userId, p.id)));
      if (delta) await db.update(schema.users).set({ rating: sql`${schema.users.rating} + ${delta}` }).where(eq(schema.users.id, p.id));
    }
    await db.update(schema.rooms).set({ status: 'waiting', updatedAt: new Date() }).where(eq(schema.rooms.id, room.id));
  }

  // ---------- turn timer ----------

  private clearTimer(game: LiveGame) {
    if (game.timer) clearTimeout(game.timer);
    game.timer = null;
  }

  /**
   * Starts the turn clock. Offline players are timed out so the others can go on,
   * but when nobody at the table is connected the game waits.
   */
  private restartTimer(room: Room) {
    const game = room.game!;
    this.clearTimer(game);
    if (!this.anyoneOnline(room)) {
      game.deadline = null;
      return;
    }
    const turnSeconds = gameSettingsSync().turnSeconds;
    game.deadline = Date.now() + turnSeconds * 1000;
    const seq = game.state.seq;
    game.timer = setTimeout(() => {
      if (room.game !== game || game.state.seq !== seq || game.state.phase === 'finished') return;
      const current = game.state.players[game.state.currentPlayerIndex]!.id;
      this.apply(room, { type: 'timeout', playerId: current });
    }, turnSeconds * 1000 + 300);
  }

  // ---------- admin ----------

  /** Rooms the server has in memory (waiting rooms that somebody opened, and running games). */
  adminRooms() {
    return [...this.rooms.values()].map((r) => ({
      code: r.code,
      name: r.name,
      status: r.status,
      isPublic: r.isPublic,
      maxPlayers: r.maxPlayers,
      ownerId: r.ownerId,
      players: this.snapshot(r).players,
      game: r.game && r.status === 'playing'
        ? {
            id: r.game.id,
            seq: r.game.state.seq,
            current: this.profile(r.game.state.players[r.game.state.currentPlayerIndex]!.id).nickname,
            cards: r.game.state.players.map((p) => ({ nickname: this.profile(p.id).nickname, count: p.hand.length })),
            paused: r.game.timer === null,
          }
        : null,
    }));
  }

  onlineCount(): number {
    return this.online.size;
  }

  activeGames(): number {
    return [...this.rooms.values()].filter((r) => r.status === 'playing').length;
  }

  /** Stops a stuck game: no winner, the room goes back to the lobby. */
  async adminEndGame(code: string): Promise<boolean> {
    const room = await this.getRoom(code);
    if (!room?.game || room.status !== 'playing') return false;
    const game = room.game;
    this.clearTimer(game);
    await game.saving;
    room.status = 'waiting';
    room.game = null;
    await db.update(schema.games).set({ status: 'aborted', finishedAt: new Date() }).where(eq(schema.games.id, game.id));
    await db.update(schema.rooms).set({ status: 'waiting', currentGameId: null, updatedAt: new Date() }).where(eq(schema.rooms.id, room.id));
    this.io.to(roomChannel(room.code)).emit('game:state', null);
    for (const p of game.state.players) this.overlay.to(overlayChannel(p.id)).emit('overlay:state', null);
    this.emitRoom(room);
    return true;
  }

  /** Closes a room for everyone (ending its game first). */
  async adminDeleteRoom(code: string): Promise<boolean> {
    const room = await this.getRoom(code);
    if (!room) return false;
    if (room.status === 'playing') await this.adminEndGame(code);
    this.rooms.delete(room.code);
    for (const id of room.members.keys()) this.overlay.to(overlayChannel(id)).emit('overlay:room', null);
    await db.update(schema.rooms).set({ status: 'closed', updatedAt: new Date() }).where(eq(schema.rooms.id, room.id));
    await db.delete(schema.roomPlayers).where(eq(schema.roomPlayers.roomId, room.id));
    this.io.to(roomChannel(room.code)).emit('room:kicked');
    this.io.in(roomChannel(room.code)).socketsLeave(roomChannel(room.code));
    return true;
  }

  /** Drops every connection of a user (after a ban). */
  disconnectUser(userId: string) {
    this.io.in(userChannel(userId)).disconnectSockets(true);
    this.overlay.in(overlayChannel(userId)).disconnectSockets(true);
  }

  /** Forget cached names/avatars (after an admin edits a user). */
  forgetProfile(userId: string) {
    this.profiles.delete(userId);
  }

  recordError(message: string, details: { gameId?: string; roomCode?: string; userId?: string; error?: string }) {
    console.error('[game]', message, details);
    void db
      .insert(schema.gameErrors)
      .values({ message, gameId: details.gameId ?? null, roomCode: details.roomCode ?? null, userId: details.userId ?? null, details })
      .catch(() => undefined);
  }

  private async touch(room: Room) {
    await db.update(schema.rooms).set({ updatedAt: new Date() }).where(eq(schema.rooms.id, room.id));
  }
}
