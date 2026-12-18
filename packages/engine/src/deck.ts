import { COLORS, type Card, type Rng } from './types';

/** Classic 108-card deck. */
export function createDeck(): Card[] {
  const cards: Card[] = [];
  for (const color of COLORS) {
    cards.push({ id: `${color}-0`, kind: 'number', color, value: 0 });
    for (const copy of ['a', 'b']) {
      for (let value = 1; value <= 9; value++) {
        cards.push({ id: `${color}-${value}-${copy}`, kind: 'number', color, value });
      }
      cards.push({ id: `${color}-skip-${copy}`, kind: 'skip', color, value: null });
      cards.push({ id: `${color}-reverse-${copy}`, kind: 'reverse', color, value: null });
      cards.push({ id: `${color}-draw2-${copy}`, kind: 'draw2', color, value: null });
    }
  }
  for (let i = 1; i <= 4; i++) {
    cards.push({ id: `wild-${i}`, kind: 'wild', color: null, value: null });
    cards.push({ id: `wild4-${i}`, kind: 'wild4', color: null, value: null });
  }
  return cards;
}

/** Fisher–Yates shuffle, returns a new array. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Points a card is worth to the winner. */
export function cardPoints(card: Card): number {
  switch (card.kind) {
    case 'number':
      return card.value ?? 0;
    case 'skip':
    case 'reverse':
    case 'draw2':
      return 20;
    case 'wild':
    case 'wild4':
      return 50;
  }
}

/** Deterministic seeded random generator (mulberry32), handy for tests and replays. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
