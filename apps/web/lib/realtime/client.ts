'use client';

import { io, type Socket } from 'socket.io-client';
import type { ClientToServer, ServerToClient, ServerToOverlay } from './protocol';

export type GameSocket = Socket<ServerToClient, ClientToServer>;

let socket: GameSocket | null = null;

/** One connection per tab; the session cookie authenticates it. */
export function getSocket(): GameSocket {
  socket ??= io({ withCredentials: true, transports: ['websocket', 'polling'] });
  return socket;
}

export function overlaySocket(token: string): Socket<ServerToOverlay, object> {
  return io('/overlay', { auth: { token }, transports: ['websocket', 'polling'] });
}
