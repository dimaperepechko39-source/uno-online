import { describe, expect, it } from 'vitest';
import {
  applyAction,
  chooseBotAction,
  createDeck,
  createGame,
  getPlayerView,
  seededRng,
  type ActionResult,
  type Card,
  type Color,
  type GameAction,
  type GameState,
} from '../src';

// ---------- helpers ----------

let uid = 0;
function c(spec: string): Card {
  // "r5", "b-skip", "g-reverse", "y-draw2", "wild", "wild4"
  uid++;
  if (spec === 'wild' || spec === 'wild4') return { id: `${spec}-t${uid}`, kind: spec, color: null, value: null };
  const colors: Record<string, Color> = { r: 'red', y: 'yellow', g: 'green', b: 'blue' };
  const color = colors[spec[0]!]!;
  const rest = spec.slice(1).replace(/^-/, '');
  if (/^\d$/.test(rest)) return { id: `${color}-${rest}-t${uid}`, kind: 'number', color, value: Number(rest) };
  return { id: `${color}-${rest}-t${uid}`, kind: rest as Card['kind'], color, value: null };
}

function setup(opts: {
  hands: string[][];
  top: string;
  color?: Color;
  drawPile?: string[];
  current?: number;
  direction?: 1 | -1;
}): GameState {
  const base = createGame({ playerIds: opts.hands.map((_, i) => `p${i}`), rng: seededRng(1), dealerIndex: 0 });
  const top = c(opts.top);
  return {
    ...base,
    players: opts.hands.map((h, i) => ({ id: `p${i}`, hand: h.map(c), unoCalled: false })),
    discardPile: [top],
    drawPile: (opts.drawPile ?? ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8']).map(c),
    currentColor: opts.color ?? top.color ?? 'red',
    currentPlayerIndex: opts.current ?? 0,
    direction: opts.direction ?? 1,
    phase: 'turn',
  };
}

function ok(result: ActionResult): GameState {
  if (!result.ok) throw new Error(`Expected ok, got ${result.error}`);
  return result.state;
}

function cardId(state: GameState, player: number, index: number): string {
  return state.players[player]!.hand[index]!.id;
}

// ---------- deck & setup ----------

describe('deck', () => {
  it('has the classic 108 cards', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(108);
    expect(new Set(deck.map((x) => x.id)).size).toBe(108);
    expect(deck.filter((x) => x.kind === 'wild')).toHaveLength(4);
    expect(deck.filter((x) => x.kind === 'wild4')).toHaveLength(4);
    expect(deck.filter((x) => x.kind === 'number' && x.value === 0)).toHaveLength(4);
    expect(deck.filter((x) => x.kind === 'number' && x.value === 5)).toHaveLength(8);
    expect(deck.filter((x) => x.kind === 'draw2')).toHaveLength(8);
  });
});

describe('createGame', () => {
  it('deals 7 cards each and keeps all 108 cards', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const g = createGame({ playerIds: ['a', 'b', 'c', 'd'], rng: seededRng(seed) });
      const total = g.drawPile.length + g.discardPile.length + g.players.reduce((n, p) => n + p.hand.length, 0);
      expect(total).toBe(108);
      expect(g.discardPile[0]!.kind).not.toBe('wild4');
    }
  });

  it('rejects wrong player counts', () => {
    expect(() => createGame({ playerIds: ['a'] })).toThrow();
    expect(() => createGame({ playerIds: Array.from({ length: 11 }, (_, i) => `p${i}`) })).toThrow();
    expect(() => createGame({ playerIds: ['a', 'a'] })).toThrow();
  });

  it('applies the first card effect', () => {
    // Find seeds that produce each kind of first card and check the effect.
    const seen = new Set<string>();
    for (let seed = 1; seed < 3000 && seen.size < 5; seed++) {
      const g = createGame({ playerIds: ['a', 'b', 'c', 'd'], rng: seededRng(seed), dealerIndex: 0 });
      const first = g.discardPile[0]!;
      seen.add(first.kind);
      switch (first.kind) {
        case 'number':
          expect(g.currentPlayerIndex).toBe(1);
          break;
        case 'skip':
          expect(g.currentPlayerIndex).toBe(2);
          break;
        case 'reverse':
          expect(g.currentPlayerIndex).toBe(0);
          expect(g.direction).toBe(-1);
          break;
        case 'draw2':
          expect(g.players[1]!.hand).toHaveLength(9);
          expect(g.currentPlayerIndex).toBe(2);
          break;
        case 'wild':
          expect(g.phase).toBe('chooseColor');
          expect(g.currentPlayerIndex).toBe(1);
          break;
      }
    }
    expect(seen.size).toBe(5);
  });
});

// ---------- basic moves ----------

describe('playing cards', () => {
  it('allows matching colour or number and rejects others', () => {
    const s = setup({ hands: [['r7', 'b5', 'g3', 'y9'], ['r1']], top: 'b7' });
    expect(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0) }).ok).toBe(true); // same number
    expect(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 1) }).ok).toBe(true); // same colour
    const bad = applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 2) });
    expect(bad).toEqual({ ok: false, error: 'CARD_NOT_PLAYABLE' });
  });

  it('matches action cards by symbol', () => {
    const s = setup({ hands: [['r-skip', 'g1'], ['r1']], top: 'b-skip' });
    expect(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0) }).ok).toBe(true);
  });

  it('rejects moves out of turn and unknown cards', () => {
    const s = setup({ hands: [['r7', 'r1'], ['r5', 'r2']], top: 'r3' });
    expect(applyAction(s, { type: 'play', playerId: 'p1', cardId: cardId(s, 1, 0) })).toEqual({ ok: false, error: 'NOT_YOUR_TURN' });
    expect(applyAction(s, { type: 'play', playerId: 'p0', cardId: 'nope' })).toEqual({ ok: false, error: 'CARD_NOT_IN_HAND' });
    expect(applyAction(s, { type: 'draw', playerId: 'ghost' })).toEqual({ ok: false, error: 'UNKNOWN_PLAYER' });
  });

  it('does not mutate the input state', () => {
    const s = setup({ hands: [['r7', 'r1'], ['r5', 'r2']], top: 'r3' });
    const before = JSON.stringify(s);
    ok(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0) }));
    expect(JSON.stringify(s)).toBe(before);
  });

  it('rejects a stale sequence number (double move protection)', () => {
    const s = setup({ hands: [['r7', 'r1'], ['r5', 'r2']], top: 'r3' });
    const action: GameAction = { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0) };
    const s1 = ok(applyAction(s, action, { expectedSeq: 0 }));
    expect(s1.seq).toBe(1);
    expect(applyAction(s1, action, { expectedSeq: 0 })).toEqual({ ok: false, error: 'STALE_SEQ' });
  });

  it('passes the turn clockwise', () => {
    const s = setup({ hands: [['r7', 'r1'], ['r5', 'r2'], ['g1', 'g2']], top: 'r3' });
    const s1 = ok(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0) }));
    expect(s1.currentPlayerIndex).toBe(1);
  });
});

describe('action cards', () => {
  it('skip jumps over the next player', () => {
    const s = setup({ hands: [['r-skip', 'r1'], ['r5'], ['g1']], top: 'r3' });
    const s1 = ok(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0) }));
    expect(s1.currentPlayerIndex).toBe(2);
  });

  it('reverse changes direction', () => {
    const s = setup({ hands: [['r-reverse', 'r1'], ['r5'], ['g1'], ['g2']], top: 'r3' });
    const s1 = ok(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0) }));
    expect(s1.direction).toBe(-1);
    expect(s1.currentPlayerIndex).toBe(3);
  });

  it('reverse acts as skip with two players', () => {
    const s = setup({ hands: [['r-reverse', 'r1'], ['r5']], top: 'r3' });
    const s1 = ok(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0) }));
    expect(s1.currentPlayerIndex).toBe(0);
  });

  it('+2 makes the next player draw two and lose the turn', () => {
    const s = setup({ hands: [['r-draw2', 'r1'], ['r5'], ['g1']], top: 'r3' });
    const s1 = ok(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0) }));
    expect(s1.players[1]!.hand).toHaveLength(3);
    expect(s1.currentPlayerIndex).toBe(2);
  });

  it('+2 cannot be stacked on +2 in classic rules', () => {
    const s = setup({ hands: [['r-draw2', 'r1'], ['b-draw2', 'b1'], ['g1']], top: 'r3' });
    const s1 = ok(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0) }));
    // p1 already drew and was skipped; it is p2's turn.
    expect(s1.currentPlayerIndex).toBe(2);
    expect(applyAction(s1, { type: 'play', playerId: 'p1', cardId: cardId(s1, 1, 0) })).toEqual({ ok: false, error: 'NOT_YOUR_TURN' });
  });

  it('wild needs a colour and sets it', () => {
    const s = setup({ hands: [['wild', 'r1'], ['r5']], top: 'g3' });
    expect(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0) })).toEqual({ ok: false, error: 'COLOR_REQUIRED' });
    const s1 = ok(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0), chosenColor: 'blue' }));
    expect(s1.currentColor).toBe('blue');
    expect(s1.currentPlayerIndex).toBe(1);
  });
});

describe('wild draw four', () => {
  it('accepted: next player draws four and is skipped', () => {
    const s = setup({ hands: [['wild4', 'b1'], ['r5'], ['g1']], top: 'g3' });
    const s1 = ok(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0), chosenColor: 'blue' }));
    expect(s1.phase).toBe('challenge');
    expect(s1.currentPlayerIndex).toBe(1);
    const s2 = ok(applyAction(s1, { type: 'acceptDraw4', playerId: 'p1' }));
    expect(s2.players[1]!.hand).toHaveLength(5);
    expect(s2.currentPlayerIndex).toBe(2);
  });

  it('challenge succeeds when the player had the active colour', () => {
    const s = setup({ hands: [['wild4', 'g1'], ['r5'], ['b1']], top: 'g3' });
    const s1 = ok(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0), chosenColor: 'blue' }));
    const s2 = ok(applyAction(s1, { type: 'challengeDraw4', playerId: 'p1' }));
    expect(s2.players[0]!.hand).toHaveLength(5);
    expect(s2.players[1]!.hand).toHaveLength(1);
    expect(s2.currentPlayerIndex).toBe(1); // challenger plays normally
    expect(s2.phase).toBe('turn');
  });

  it('challenge fails when the play was legal: challenger draws six', () => {
    const s = setup({ hands: [['wild4', 'b1'], ['r5'], ['b2']], top: 'g3' });
    const s1 = ok(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0), chosenColor: 'blue' }));
    const s2 = ok(applyAction(s1, { type: 'challengeDraw4', playerId: 'p1' }));
    expect(s2.players[1]!.hand).toHaveLength(7);
    expect(s2.currentPlayerIndex).toBe(2);
  });

  it('nobody else may act during the challenge', () => {
    const s = setup({ hands: [['wild4', 'b1'], ['r5'], ['b2']], top: 'g3' });
    const s1 = ok(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0), chosenColor: 'blue' }));
    expect(applyAction(s1, { type: 'draw', playerId: 'p1' })).toEqual({ ok: false, error: 'WRONG_PHASE' });
    expect(applyAction(s1, { type: 'acceptDraw4', playerId: 'p2' })).toEqual({ ok: false, error: 'NOT_YOUR_TURN' });
  });
});

describe('drawing', () => {
  it('a playable drawn card may be played right away', () => {
    const s = setup({ hands: [['g1', 'g2'], ['r5']], top: 'r3', drawPile: ['r9'] });
    const s1 = ok(applyAction(s, { type: 'draw', playerId: 'p0' }));
    expect(s1.phase).toBe('drawnCard');
    expect(s1.currentPlayerIndex).toBe(0);
    // Only the drawn card may be played.
    expect(applyAction(s1, { type: 'play', playerId: 'p0', cardId: cardId(s1, 0, 0) })).toEqual({ ok: false, error: 'ONLY_DRAWN_CARD' });
    const s2 = ok(applyAction(s1, { type: 'play', playerId: 'p0', cardId: s1.drawnCardId! }));
    expect(s2.players[0]!.hand).toHaveLength(2);
    expect(s2.currentPlayerIndex).toBe(1);
  });

  it('a playable drawn card may be kept with pass', () => {
    const s = setup({ hands: [['g1', 'g2'], ['r5']], top: 'r3', drawPile: ['r9'] });
    const s1 = ok(applyAction(s, { type: 'draw', playerId: 'p0' }));
    const s2 = ok(applyAction(s1, { type: 'pass', playerId: 'p0' }));
    expect(s2.players[0]!.hand).toHaveLength(3);
    expect(s2.currentPlayerIndex).toBe(1);
  });

  it('an unplayable drawn card ends the turn', () => {
    const s = setup({ hands: [['g1', 'g2'], ['r5']], top: 'r3', drawPile: ['b9'] });
    const s1 = ok(applyAction(s, { type: 'draw', playerId: 'p0' }));
    expect(s1.phase).toBe('turn');
    expect(s1.currentPlayerIndex).toBe(1);
  });

  it('pass is only allowed after drawing', () => {
    const s = setup({ hands: [['g1', 'g2'], ['r5']], top: 'r3' });
    expect(applyAction(s, { type: 'pass', playerId: 'p0' })).toEqual({ ok: false, error: 'WRONG_PHASE' });
  });

  it('reshuffles the discard pile when the deck runs out', () => {
    const s = setup({ hands: [['g1', 'g2'], ['r5']], top: 'r3', drawPile: [] });
    s.discardPile = [c('b1'), c('b2'), c('r3')];
    const r = applyAction(s, { type: 'draw', playerId: 'p0' });
    const s1 = ok(r);
    expect(r.ok && r.events.some((e) => e.type === 'deckReshuffled')).toBe(true);
    expect(s1.discardPile).toHaveLength(1);
    expect(s1.discardPile[0]!.id).toBe(s.discardPile[2]!.id);
    expect(s1.players[0]!.hand).toHaveLength(3);
  });
});

describe('UNO call', () => {
  it('playing down to one card without UNO can be caught for 2 cards', () => {
    const s = setup({ hands: [['r1', 'r2'], ['g5', 'g6'], ['b1']], top: 'r3' });
    const s1 = ok(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0) }));
    expect(s1.unoVulnerableId).toBe('p0');
    const s2 = ok(applyAction(s1, { type: 'catchUno', playerId: 'p2', targetId: 'p0' }));
    expect(s2.players[0]!.hand).toHaveLength(3);
    expect(s2.unoVulnerableId).toBeNull();
  });

  it('calling UNO with the play protects the player', () => {
    const s = setup({ hands: [['r1', 'r2'], ['g5', 'g6']], top: 'r3' });
    const s1 = ok(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0), callUno: true }));
    expect(s1.unoVulnerableId).toBeNull();
    expect(applyAction(s1, { type: 'catchUno', playerId: 'p1', targetId: 'p0' })).toEqual({ ok: false, error: 'CANNOT_CATCH' });
  });

  it('a late UNO call before being caught still counts', () => {
    const s = setup({ hands: [['r1', 'r2'], ['g5', 'g6']], top: 'r3' });
    const s1 = ok(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0) }));
    const s2 = ok(applyAction(s1, { type: 'callUno', playerId: 'p0' }));
    expect(s2.unoVulnerableId).toBeNull();
  });

  it('the window closes once the next player moves', () => {
    const s = setup({ hands: [['r1', 'r2'], ['r5', 'g6', 'g7'], ['b1']], top: 'r3' });
    const s1 = ok(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0) }));
    const s2 = ok(applyAction(s1, { type: 'play', playerId: 'p1', cardId: cardId(s1, 1, 0) }));
    expect(s2.unoVulnerableId).toBeNull();
    expect(applyAction(s2, { type: 'catchUno', playerId: 'p2', targetId: 'p0' })).toEqual({ ok: false, error: 'CANNOT_CATCH' });
  });

  it('cannot call UNO with many cards or catch yourself', () => {
    const s = setup({ hands: [['r1', 'r2', 'r4'], ['g5', 'g6']], top: 'r3' });
    expect(applyAction(s, { type: 'callUno', playerId: 'p0' })).toEqual({ ok: false, error: 'CANNOT_CALL_UNO' });
    const t = setup({ hands: [['r1', 'r2'], ['g5', 'g6']], top: 'r3' });
    const t1 = ok(applyAction(t, { type: 'play', playerId: 'p0', cardId: cardId(t, 0, 0) }));
    expect(applyAction(t1, { type: 'catchUno', playerId: 'p0', targetId: 'p0' })).toEqual({ ok: false, error: 'CANNOT_CATCH' });
  });
});

describe('end of game', () => {
  it('playing the last card wins and scores the other hands', () => {
    const s = setup({ hands: [['r1'], ['g5', 'wild'], ['b-skip']], top: 'r3' });
    s.players[0]!.unoCalled = true;
    const r = applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0) });
    const s1 = ok(r);
    expect(s1.phase).toBe('finished');
    expect(s1.winnerId).toBe('p0');
    expect(s1.winnerPoints).toBe(5 + 50 + 20);
    expect(applyAction(s1, { type: 'draw', playerId: 'p1' })).toEqual({ ok: false, error: 'GAME_FINISHED' });
  });

  it('a final +2 still makes the next player draw', () => {
    const s = setup({ hands: [['r-draw2'], ['g5']], top: 'r3', drawPile: ['b1', 'b2'] });
    const s1 = ok(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0) }));
    expect(s1.players[1]!.hand).toHaveLength(3);
    expect(s1.winnerPoints).toBe(5 + 1 + 2);
  });
});

describe('timeout', () => {
  it('draws a card and passes the turn', () => {
    const s = setup({ hands: [['g1', 'g2'], ['r5']], top: 'r3', drawPile: ['r9'] });
    const s1 = ok(applyAction(s, { type: 'timeout', playerId: 'p0' }));
    expect(s1.players[0]!.hand).toHaveLength(3);
    expect(s1.currentPlayerIndex).toBe(1);
    expect(s1.phase).toBe('turn');
  });

  it('accepts a pending +4', () => {
    const s = setup({ hands: [['wild4', 'b1'], ['r5'], ['g1']], top: 'g3' });
    const s1 = ok(applyAction(s, { type: 'play', playerId: 'p0', cardId: cardId(s, 0, 0), chosenColor: 'blue' }));
    const s2 = ok(applyAction(s1, { type: 'timeout', playerId: 'p1' }));
    expect(s2.players[1]!.hand).toHaveLength(5);
    expect(s2.currentPlayerIndex).toBe(2);
  });
});

describe('player view', () => {
  it('hides other hands and the deck', () => {
    const g = createGame({ playerIds: ['a', 'b', 'c'], rng: seededRng(7) });
    const v = getPlayerView(g, 'a');
    expect(v.hand).toEqual(g.players[0]!.hand);
    expect(v.players.map((p) => p.cardCount)).toEqual(g.players.map((p) => p.hand.length));
    const json = JSON.stringify(v);
    for (const card of [...g.players[1]!.hand, ...g.players[2]!.hand, ...g.drawPile]) {
      expect(json).not.toContain(`"${card.id}"`);
    }
  });
});

describe('full games with bots', () => {
  it('always finish with a winner and conserve cards', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rng = seededRng(seed);
      const n = 2 + (seed % 9);
      let g = createGame({ playerIds: Array.from({ length: n }, (_, i) => `bot${i}`), rng });
      let steps = 0;
      while (g.phase !== 'finished') {
        const id = g.players[g.currentPlayerIndex]!.id;
        const action = chooseBotAction(g, id)!;
        g = ok(applyAction(g, action, { rng }));
        const total = g.drawPile.length + g.discardPile.length + g.players.reduce((s, p) => s + p.hand.length, 0);
        expect(total).toBe(108);
        if (++steps > 5000) throw new Error(`seed ${seed} did not finish`);
      }
      expect(g.winnerId).not.toBeNull();
      expect(g.players.find((p) => p.id === g.winnerId)!.hand).toHaveLength(0);
    }
  });
});
