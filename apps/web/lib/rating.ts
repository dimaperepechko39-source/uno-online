/**
 * Elo-style rating for multiplayer UNO: the winner "beats" every other player.
 * Each pair moves by K·(1 − expected); K shrinks with the table size so that a
 * big table does not swing ratings too hard. The sum of all changes is zero.
 */
export const START_RATING = 1000;

export function ratingChanges(ratings: Map<string, number>, winnerId: string): Map<string, number> {
  const out = new Map<string, number>([...ratings.keys()].map((id) => [id, 0]));
  const rw = ratings.get(winnerId);
  const others = [...ratings.keys()].filter((id) => id !== winnerId);
  if (rw === undefined || !others.length) return out;
  const k = 32 / Math.sqrt(others.length);
  let gained = 0;
  for (const id of others) {
    const rl = ratings.get(id)!;
    const expectedWin = 1 / (1 + 10 ** ((rl - rw) / 400));
    const d = Math.max(1, Math.round(k * (1 - expectedWin)));
    out.set(id, -d);
    gained += d;
  }
  out.set(winnerId, gained);
  return out;
}
