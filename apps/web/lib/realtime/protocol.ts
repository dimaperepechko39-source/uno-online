import type { GameAction, GameEvent, PlayerView } from '@uno/engine';

/** Messages between the browser and the game server (Socket.IO). Shared by both sides. */

export const ROOM_CODE_LENGTH = 6;
export const MIN_ROOM_PLAYERS = 2;
export const MAX_ROOM_PLAYERS = 10;

export interface PlayerInfo {
  id: string;
  nickname: string;
  image: string | null;
}

export interface RoomPlayer extends PlayerInfo {
  ready: boolean;
  online: boolean;
}

export interface RoomSnapshot {
  code: string;
  name: string;
  ownerId: string;
  maxPlayers: number;
  /** Fewest players needed to start (admin setting). */
  minPlayers: number;
  isPublic: boolean;
  status: 'waiting' | 'playing';
  players: RoomPlayer[];
}

export interface GameSnapshot {
  gameId: string;
  view: PlayerView;
  /** Players in seat order with names, for the table. */
  players: PlayerInfo[];
  /** When the current turn times out (epoch ms), or null. */
  deadline: number | null;
  /** Server clock when this was sent, to correct the client's clock. */
  serverNow: number;
}

/** A move as the client sends it: the server adds who made it. */
export type ClientAction = GameAction extends infer A ? (A extends GameAction ? Omit<A, 'playerId'> : never) : never;

export type Ack<T = object> = ({ ok: true } & T) | { ok: false; error: RoomError | string };

export type RoomError =
  | 'UNAUTHORIZED'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'GAME_IN_PROGRESS'
  | 'NOT_IN_ROOM'
  | 'NOT_OWNER'
  | 'NOT_ENOUGH_PLAYERS'
  | 'NOT_READY'
  | 'BAD_REQUEST'
  | 'RATE_LIMITED'
  | 'MAINTENANCE'
  | 'ROOM_TYPE_DISABLED'
  | 'GAME_ERROR'
  | 'TWITCH_NOT_LINKED'
  | 'TWITCH_SCOPE'
  | 'TWITCH_FAILED'
  | 'TWITCH_WAIT';

export interface CreateRoomInput {
  name: string;
  maxPlayers: number;
  isPublic: boolean;
}

export interface ClientToServer {
  'room:create': (input: CreateRoomInput, ack: (r: Ack<{ code: string }>) => void) => void;
  'room:join': (code: string, ack: (r: Ack) => void) => void;
  'room:leave': (ack: (r: Ack) => void) => void;
  'room:ready': (ready: boolean) => void;
  'room:kick': (userId: string) => void;
  'room:start': (ack: (r: Ack) => void) => void;
  /** Posts an invite to this room in the owner's own Twitch chat. */
  'room:twitchInvite': (locale: string, ack: (r: Ack) => void) => void;
  'game:action': (input: { action: ClientAction; seq: number }, ack: (r: Ack) => void) => void;
  /** General chat on the home page. */
  'chat:join': (ack: (r: { messages: ChatMessage[]; canModerate: boolean }) => void) => void;
  'chat:send': (text: string, ack: (r: Ack) => void) => void;
  'chat:delete': (id: number) => void;
  /** The demo vs bots runs in the browser; it reports its table for the player's own OBS overlay. */
  'demo:update': (input: DemoUpdate | null) => void;
}

/** Demo table for the OBS overlay: the human player's view, cards already hidden. */
export interface DemoUpdate {
  snapshot: Omit<GameSnapshot, 'serverNow' | 'deadline'> & { msLeft: number | null };
  events: GameEvent[];
}

export interface ServerToClient {
  'room:state': (room: RoomSnapshot) => void;
  'room:kicked': () => void;
  'game:state': (game: GameSnapshot | null) => void;
  'game:events': (events: GameEvent[]) => void;
  'chat:message': (message: ChatMessage) => void;
  'chat:deleted': (id: number) => void;
  /** Players with the home page open (unique accounts). */
  'chat:online': (count: number) => void;
}

export interface ChatMessage {
  id: number;
  userId: string;
  nickname: string;
  image: string | null;
  role: 'user' | 'moderator' | 'admin';
  rating: number;
  /** The author linked a Twitch account. */
  twitch: boolean;
  text: string;
  at: number;
  deleted: boolean;
}

export const CHAT_MAX_LENGTH = 300;

/** The OBS overlay: same table, never the owner's cards. */
export interface OverlayToServer {}

export interface ServerToOverlay {
  'overlay:state': (game: GameSnapshot | null) => void;
  /** The room the streamer sits in (lobby with its code), or null. */
  'overlay:room': (room: RoomSnapshot | null) => void;
  'game:events': (events: GameEvent[]) => void;
}
