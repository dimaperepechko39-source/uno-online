import type { RoomManager } from '@/server/manager';

/** The game server's room manager (same process as Next.js), or null when it is not running (e.g. `next dev` alone). */
export function roomManager(): RoomManager | null {
  return (globalThis as unknown as { unoRoomManager?: RoomManager }).unoRoomManager ?? null;
}
