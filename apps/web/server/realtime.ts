import type { Server as HttpServer } from 'node:http';
import { eq } from 'drizzle-orm';
import { Server } from 'socket.io';
import { getAuth } from '@/lib/server/auth';
import { db, schema } from '@/lib/server/db';
import { getGameSettings } from '@/lib/server/settings';
import { BASE_URL } from '@/lib/server/env';
import { sendToOwnTwitchChat } from '@/lib/server/twitchChat';
import { addChatMessage, chatHistory, deleteChatMessage } from '@/lib/server/chat';
import { compiledChatFilter } from '@/lib/server/chatFilter';
import { censor } from '@/lib/chatFilter';
import { format, getMessages, isLocale } from '@/lib/i18n';
import { CHAT_MAX_LENGTH, type ClientToServer, type ServerToClient, type ServerToOverlay } from '@/lib/realtime/protocol';
import { overlayChannel, roomChannel, RoomManager, userChannel } from './manager';

interface SocketData {
  userId: string;
  staff: boolean;
  roomCode: string | null;
  /** Simple flood protection: events in the current second. */
  bucket: { second: number; count: number };
}

const MAX_EVENTS_PER_SECOND = 15;
/** One Twitch chat invite per streamer per 30 s. */
const TWITCH_INVITE_GAP_MS = 30_000;
const twitchInviteAt = new Map<string, number>();
const CHAT_CHANNEL = 'chat';
/** One chat message per player per 3 s. */
const CHAT_GAP_MS = 3_000;
const chatAt = new Map<string, number>();

function toHeaders(raw: Record<string, string | string[] | undefined>): Headers {
  const h = new Headers();
  for (const [k, v] of Object.entries(raw)) {
    if (v === undefined) continue;
    h.set(k, Array.isArray(v) ? v.join(', ') : v);
  }
  return h;
}

export async function attachRealtime(httpServer: HttpServer) {
  const io = new Server<ClientToServer, ServerToClient, object, SocketData>(httpServer, {
    // Leave other WebSocket upgrades (Next.js hot reload) alone.
    destroyUpgrade: false,
    serveClient: false,
  });
  const overlay = io.of('/overlay') as unknown as import('socket.io').Namespace<object, ServerToOverlay>;
  const manager = new RoomManager(io, overlay);

  // "N online" in the home chat: unique accounts with the chat open, sent at most twice a second.
  let onlineTimer: ReturnType<typeof setTimeout> | null = null;
  const broadcastChatOnline = async () => {
    if (onlineTimer) return;
    onlineTimer = setTimeout(async () => {
      onlineTimer = null;
      const sockets = await io.in(CHAT_CHANNEL).fetchSockets();
      io.to(CHAT_CHANNEL).emit('chat:online', new Set(sockets.map((x) => x.data.userId)).size);
    }, 500);
  };

  // Only signed-in, not banned users; the session cookie comes with the handshake.
  io.use(async (socket, next) => {
    try {
      const session = await (await getAuth()).api.getSession({ headers: toHeaders(socket.handshake.headers) });
      const user = session?.user as
        | { id: string; nickname?: string; name: string; image?: string | null; banned?: boolean; role?: string }
        | undefined;
      if (!user || user.banned) return next(new Error('UNAUTHORIZED'));
      socket.data.userId = user.id;
      socket.data.staff = user.role === 'admin' || user.role === 'moderator';
      socket.data.roomCode = null;
      socket.data.bucket = { second: 0, count: 0 };
      manager.setProfile({ id: user.id, nickname: user.nickname ?? user.name, image: user.image ?? null });
      next();
    } catch (e) {
      next(e instanceof Error ? e : new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId;
    socket.join(userChannel(userId));
    manager.connected(userId);

    const limited = () => {
      const now = Math.floor(Date.now() / 1000);
      const b = socket.data.bucket;
      if (b.second !== now) {
        b.second = now;
        b.count = 0;
      }
      return ++b.count > MAX_EVENTS_PER_SECOND;
    };
    const safe =
      <A extends unknown[]>(fn: (...args: A) => Promise<void> | void) =>
      async (...args: A) => {
        const ack = args[args.length - 1];
        if (limited()) {
          if (typeof ack === 'function') ack({ ok: false, error: 'RATE_LIMITED' });
          return;
        }
        try {
          await fn(...args);
        } catch (e) {
          manager.recordError('socket handler failed', { userId, roomCode: socket.data.roomCode ?? undefined, error: String(e) });
          if (typeof ack === 'function') ack({ ok: false, error: 'BAD_REQUEST' });
        }
      };

    socket.on(
      'room:create',
      safe(async (input, ack) => {
        ack(await manager.create(userId, input, socket.data.staff));
      }),
    );

    socket.on(
      'room:join',
      safe(async (code, ack) => {
        const r = await manager.join(userId, code, socket.data.staff);
        if (!r.ok) return ack(r);
        if (socket.data.roomCode && socket.data.roomCode !== r.room.code) socket.leave(roomChannel(socket.data.roomCode));
        socket.data.roomCode = r.room.code;
        socket.join(roomChannel(r.room.code));
        ack({ ok: true });
        manager.sendState(r.room, userId);
      }),
    );

    socket.on(
      'room:leave',
      safe(async (ack) => {
        const code = socket.data.roomCode;
        if (!code) return ack({ ok: false, error: 'NOT_IN_ROOM' });
        const r = await manager.leave(userId, code);
        if (r.ok) {
          // Every tab of this user leaves the room channel.
          const sockets = await io.in(userChannel(userId)).fetchSockets();
          for (const s of sockets) s.leave(roomChannel(code));
          socket.data.roomCode = null;
        }
        ack(r);
      }),
    );

    socket.on(
      'room:ready',
      safe(async (ready) => {
        if (socket.data.roomCode) await manager.setReady(userId, socket.data.roomCode, ready);
      }),
    );

    socket.on(
      'room:kick',
      safe(async (target) => {
        if (socket.data.roomCode) await manager.kick(userId, socket.data.roomCode, String(target));
      }),
    );

    socket.on(
      'room:start',
      safe(async (ack) => {
        if (!socket.data.roomCode) return ack({ ok: false, error: 'NOT_IN_ROOM' });
        ack(await manager.start(userId, socket.data.roomCode));
      }),
    );

    socket.on(
      'game:action',
      safe(async (input, ack) => {
        if (!socket.data.roomCode) return ack({ ok: false, error: 'NOT_IN_ROOM' });
        ack(await manager.act(userId, socket.data.roomCode, input?.action, input?.seq));
      }),
    );

    socket.on(
      'room:twitchInvite',
      safe(async (locale, ack) => {
        const code = socket.data.roomCode;
        if (!code) return ack({ ok: false, error: 'NOT_IN_ROOM' });
        const last = twitchInviteAt.get(userId) ?? 0;
        if (Date.now() - last < TWITCH_INVITE_GAP_MS) return ack({ ok: false, error: 'TWITCH_WAIT' });
        const lang = isLocale(String(locale)) ? (String(locale) as 'uk' | 'en') : 'uk';
        const text = format(getMessages(lang).room.twitchInvite, { url: `${BASE_URL}/${lang}/room/${code}` });
        twitchInviteAt.set(userId, Date.now());
        const r = await sendToOwnTwitchChat(userId, text);
        if (!r.ok) twitchInviteAt.delete(userId);
        ack(r);
      }),
    );

    // ---------- general chat on the home page ----------
    socket.on('chat:join', async (ack) => {
      if (typeof ack !== 'function') return;
      socket.join(CHAT_CHANNEL);
      void broadcastChatOnline();
      try {
        ack({ messages: await chatHistory(), canModerate: socket.data.staff });
      } catch (e) {
        manager.recordError('chat history failed', { userId, error: String(e) });
        ack({ messages: [], canModerate: socket.data.staff });
      }
    });

    socket.on(
      'chat:send',
      safe(async (raw, ack) => {
        const text = String(raw ?? '').replace(/\s+/g, ' ').trim();
        if (!text) return ack({ ok: false, error: 'BAD_REQUEST' });
        if (text.length > CHAT_MAX_LENGTH) return ack({ ok: false, error: 'TOO_LONG' });
        const last = chatAt.get(userId) ?? 0;
        if (Date.now() - last < CHAT_GAP_MS) return ack({ ok: false, error: 'TOO_FAST' });
        const filter = await compiledChatFilter();
        const clean = censor(text, filter);
        if (clean.found && filter.mode === 'block') return ack({ ok: false, error: 'BAD_WORDS' });
        chatAt.set(userId, Date.now());
        const msg = await addChatMessage(userId, clean.text);
        io.to(CHAT_CHANNEL).emit('chat:message', msg);
        ack({ ok: true });
      }),
    );

    socket.on(
      'chat:delete',
      safe(async (id) => {
        if (!socket.data.staff || typeof id !== 'number') return;
        if (await deleteChatMessage(id, userId)) io.to(CHAT_CHANNEL).emit('chat:deleted', id);
      }),
    );

    // Demo vs bots, for the player's own OBS overlay. Own small flood limit:
    // bots move fast, and a dropped update is simply replaced by the next one.
    let demoBucket = { second: 0, count: 0 };
    let sentDemo = false;
    socket.on('demo:update', (update) => {
      const now = Math.floor(Date.now() / 1000);
      if (demoBucket.second !== now) demoBucket = { second: now, count: 0 };
      if (++demoBucket.count > 20) return;
      try {
        manager.relayDemo(userId, update ?? null);
        sentDemo = update != null;
      } catch (e) {
        manager.recordError('demo relay failed', { userId, error: String(e) });
      }
    });

    socket.on('disconnect', () => {
      if (sentDemo) manager.relayDemo(userId, null);
      manager.disconnected(userId);
      void broadcastChatOnline();
    });
  });

  // OBS overlay: no login in OBS, the secret token in the link identifies the streamer.
  overlay.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (typeof token !== 'string' || token.length < 20) return next(new Error('UNAUTHORIZED'));
    const [user] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.overlayToken, token)).limit(1);
    if (!user) return next(new Error('UNAUTHORIZED'));
    (socket.data as { userId?: string }).userId = user.id;
    next();
  });
  overlay.on('connection', (socket) => {
    const userId = (socket.data as { userId: string }).userId;
    socket.join(overlayChannel(userId));
    socket.emit('overlay:state', manager.overlayStateFor(userId));
    socket.emit('overlay:room', manager.overlayRoomFor(userId));
  });

  await getGameSettings();
  await manager.restore();
  (globalThis as unknown as { unoRoomManager?: RoomManager }).unoRoomManager = manager;
  return io;
}
