import { cardPoints, createDeck, shuffle } from './deck';
import {
  COLORS,
  DEFAULT_CONFIG,
  type ActionError,
  type ActionResult,
  type Card,
  type Color,
  type GameAction,
  type GameConfig,
  type GameEvent,
  type GameState,
  type Rng,
} from './types';

export interface CreateGameOptions {
  playerIds: string[];
  config?: Partial<GameConfig>;
  rng?: Rng;
  /** Index of the dealer; random when omitted. The player after the dealer starts. */
  dealerIndex?: number;
}

export interface ApplyOptions {
  rng?: Rng;
  /** When set, the action is rejected unless it matches state.seq (protects against double moves). */
  expectedSeq?: number;
}

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;

export function createGame(options: CreateGameOptions): GameState {
  const { playerIds } = options;
  const rng = options.rng ?? Math.random;
  if (playerIds.length < MIN_PLAYERS || playerIds.length > MAX_PLAYERS) {
    throw new Error(`A game needs ${MIN_PLAYERS}-${MAX_PLAYERS} players`);
  }
  if (new Set(playerIds).size !== playerIds.length) {
    throw new Error('Player ids must be unique');
  }
  const config: GameConfig = { ...DEFAULT_CONFIG, ...options.config };
  if (config.initialHandSize * playerIds.length > 100) {
    throw new Error('Not enough cards to deal');
  }

  const dealerIndex = options.dealerIndex ?? Math.floor(rng() * playerIds.length);
  const state: GameState = {
    seq: 0,
    config,
    players: playerIds.map((id) => ({ id, hand: [], unoCalled: false })),
    drawPile: shuffle(createDeck(), rng),
    discardPile: [],
    currentColor: 'red',
    currentPlayerIndex: dealerIndex,
    direction: 1,
    phase: 'turn',
    drawnCardId: null,
    draw4: null,
    unoVulnerableId: null,
    winnerId: null,
    winnerPoints: 0,
  };

  // Deal one card at a time, starting left of the dealer.
  for (let round = 0; round < config.initialHandSize; round++) {
    for (let i = 1; i <= playerIds.length; i++) {
      const p = state.players[(dealerIndex + i) % playerIds.length]!;
      p.hand.push(state.drawPile.pop()!);
    }
  }

  // Flip the first card; a Wild Draw Four goes back into the deck.
  let first = state.drawPile.pop()!;
  while (first.kind === 'wild4') {
    state.drawPile.push(first);
    state.drawPile = shuffle(state.drawPile, rng);
    first = state.drawPile.pop()!;
  }
  state.discardPile.push(first);

  const firstPlayer = nextIndex(state, dealerIndex, 1);
  const events: GameEvent[] = [];
  switch (first.kind) {
    case 'number':
      state.currentColor = first.color!;
      state.currentPlayerIndex = firstPlayer;
      break;
    case 'skip':
      state.currentColor = first.color!;
      state.currentPlayerIndex = nextIndex(state, firstPlayer, 1);
      break;
    case 'reverse':
      // The dealer starts and play goes the other way (with two players it acts as Skip).
      state.currentColor = first.color!;
      state.direction = -1;
      state.currentPlayerIndex = dealerIndex;
      break;
    case 'draw2':
      state.currentColor = first.color!;
      drawCards(state, firstPlayer, 2, events, rng);
      state.currentPlayerIndex = nextIndex(state, firstPlayer, 1);
      break;
    case 'wild':
      // The first player picks the colour, then plays.
      state.currentPlayerIndex = firstPlayer;
      state.phase = 'chooseColor';
      break;
  }
  return state;
}

export function topCard(state: GameState): Card {
  return state.discardPile[state.discardPile.length - 1]!;
}

export function currentPlayerId(state: GameState): string {
  return state.players[state.currentPlayerIndex]!.id;
}

/** Whether a card may be put on the discard pile right now (ignores whose turn it is). */
export function isPlayable(state: GameState, card: Card): boolean {
  if (card.kind === 'wild' || card.kind === 'wild4') return true;
  if (card.color === state.currentColor) return true;
  const top = topCard(state);
  if (card.kind === 'number') return top.kind === 'number' && top.value === card.value;
  return top.kind === card.kind;
}

/** Ids of the cards this player may play now (empty when it is not their move). */
export function playableCardIds(state: GameState, playerId: string): string[] {
  if (state.phase !== 'turn' && state.phase !== 'drawnCard') return [];
  const player = state.players[state.currentPlayerIndex]!;
  if (player.id !== playerId) return [];
  if (state.phase === 'drawnCard') {
    return player.hand.some((c) => c.id === state.drawnCardId) ? [state.drawnCardId!] : [];
  }
  return player.hand.filter((c) => isPlayable(state, c)).map((c) => c.id);
}

export function applyAction(state: GameState, action: GameAction, options: ApplyOptions = {}): ActionResult {
  if (options.expectedSeq !== undefined && options.expectedSeq !== state.seq) {
    return fail('STALE_SEQ');
  }
  if (state.phase === 'finished') return fail('GAME_FINISHED');
  const actorIndex = state.players.findIndex((p) => p.id === action.playerId);
  if (actorIndex < 0) return fail('UNKNOWN_PLAYER');

  const rng = options.rng ?? Math.random;
  const s: GameState = structuredClone(state);
  const events: GameEvent[] = [];
  const error = reduce(s, action, actorIndex, events, rng);
  if (error) return fail(error);
  s.seq += 1;
  return { ok: true, state: s, events };
}

function fail(error: ActionError): ActionResult {
  return { ok: false, error };
}

function reduce(
  s: GameState,
  action: GameAction,
  actorIndex: number,
  events: GameEvent[],
  rng: Rng,
): ActionError | null {
  const actor = s.players[actorIndex]!;

  // Actions that any player may take at any time.
  if (action.type === 'callUno') {
    const canCall =
      !actor.unoCalled &&
      (actor.hand.length === 1 ||
        (actor.hand.length === 2 &&
          actorIndex === s.currentPlayerIndex &&
          (s.phase === 'turn' || s.phase === 'drawnCard')));
    if (!canCall) return 'CANNOT_CALL_UNO';
    actor.unoCalled = true;
    if (s.unoVulnerableId === actor.id) s.unoVulnerableId = null;
    events.push({ type: 'unoCalled', playerId: actor.id });
    return null;
  }
  if (action.type === 'catchUno') {
    const targetIndex = s.players.findIndex((p) => p.id === action.targetId);
    if (targetIndex < 0 || targetIndex === actorIndex || s.unoVulnerableId !== action.targetId) {
      return 'CANNOT_CATCH';
    }
    s.unoVulnerableId = null;
    drawCards(s, targetIndex, s.config.unoPenalty, events, rng);
    events.push({ type: 'unoCaught', playerId: actor.id, targetId: action.targetId, penalty: s.config.unoPenalty });
    return null;
  }

  // Everything else is a move by the current player.
  if (actorIndex !== s.currentPlayerIndex) return 'NOT_YOUR_TURN';
  // The next move closes the window for catching a missed UNO.
  const vulnerableBefore = s.unoVulnerableId;
  s.unoVulnerableId = null;

  let error: ActionError | null;
  switch (action.type) {
    case 'play':
      error = play(s, actorIndex, action.cardId, action.chosenColor, action.callUno === true, events, rng);
      break;
    case 'draw':
      error = draw(s, actorIndex, events, rng, false);
      break;
    case 'pass':
      if (s.phase !== 'drawnCard') {
        error = 'WRONG_PHASE';
        break;
      }
      events.push({ type: 'passed', playerId: actor.id });
      endTurn(s, 1);
      error = null;
      break;
    case 'chooseColor':
      if (s.phase !== 'chooseColor') {
        error = 'WRONG_PHASE';
        break;
      }
      s.currentColor = action.color;
      s.phase = 'turn';
      events.push({ type: 'colorChosen', playerId: actor.id, color: action.color });
      error = null;
      break;
    case 'acceptDraw4':
      error = resolveDraw4(s, actorIndex, false, events, rng);
      break;
    case 'challengeDraw4':
      error = resolveDraw4(s, actorIndex, true, events, rng);
      break;
    case 'timeout':
      error = timeout(s, actorIndex, events, rng);
      break;
  }
  if (error) s.unoVulnerableId = vulnerableBefore;
  return error;
}

function play(
  s: GameState,
  actorIndex: number,
  cardId: string,
  chosenColor: Color | undefined,
  callUno: boolean,
  events: GameEvent[],
  rng: Rng,
): ActionError | null {
  if (s.phase !== 'turn' && s.phase !== 'drawnCard') return 'WRONG_PHASE';
  if (s.phase === 'drawnCard' && cardId !== s.drawnCardId) return 'ONLY_DRAWN_CARD';
  const player = s.players[actorIndex]!;
  const cardIndex = player.hand.findIndex((c) => c.id === cardId);
  if (cardIndex < 0) return 'CARD_NOT_IN_HAND';
  const card = player.hand[cardIndex]!;
  if (!isPlayable(s, card)) return 'CARD_NOT_PLAYABLE';
  const isWild = card.kind === 'wild' || card.kind === 'wild4';
  if (isWild && (!chosenColor || !COLORS.includes(chosenColor))) return 'COLOR_REQUIRED';

  if (callUno && player.hand.length === 2) {
    player.unoCalled = true;
    events.push({ type: 'unoCalled', playerId: player.id });
  }

  const previousColor = s.currentColor;
  player.hand.splice(cardIndex, 1);
  s.discardPile.push(card);
  s.currentColor = isWild ? chosenColor! : card.color!;
  s.drawnCardId = null;
  s.phase = 'turn';
  events.push(isWild ? { type: 'played', playerId: player.id, card, chosenColor } : { type: 'played', playerId: player.id, card });

  if (player.hand.length > 1) player.unoCalled = false;
  if (player.hand.length === 1 && !player.unoCalled) s.unoVulnerableId = player.id;

  const n = s.players.length;
  const next = nextIndex(s, actorIndex, 1);

  if (player.hand.length === 0) {
    // A final +2 / +4 still makes the next player draw (counts towards points).
    if (card.kind === 'draw2') drawCards(s, next, 2, events, rng);
    if (card.kind === 'wild4') drawCards(s, next, 4, events, rng);
    finish(s, actorIndex, events);
    return null;
  }

  switch (card.kind) {
    case 'number':
    case 'wild':
      endTurn(s, 1);
      break;
    case 'skip':
      events.push({ type: 'skipped', playerId: s.players[next]!.id });
      endTurn(s, 2);
      break;
    case 'reverse':
      if (n === 2) {
        events.push({ type: 'skipped', playerId: s.players[next]!.id });
        endTurn(s, 2);
      } else {
        s.direction = s.direction === 1 ? -1 : 1;
        events.push({ type: 'reversed', direction: s.direction });
        endTurn(s, 1);
      }
      break;
    case 'draw2':
      drawCards(s, next, 2, events, rng);
      events.push({ type: 'skipped', playerId: s.players[next]!.id });
      endTurn(s, 2);
      break;
    case 'wild4':
      s.draw4 = {
        playerId: player.id,
        previousColor,
        wasIllegal: player.hand.some((c) => c.color === previousColor),
      };
      s.currentPlayerIndex = next;
      s.phase = 'challenge';
      break;
  }
  return null;
}

function draw(s: GameState, actorIndex: number, events: GameEvent[], rng: Rng, forcePass: boolean): ActionError | null {
  if (s.phase !== 'turn') return 'WRONG_PHASE';
  const drawn = drawCards(s, actorIndex, 1, events, rng);
  const card = drawn[0];
  if (card && !forcePass && isPlayable(s, card)) {
    s.phase = 'drawnCard';
    s.drawnCardId = card.id;
  } else {
    events.push({ type: 'passed', playerId: s.players[actorIndex]!.id });
    endTurn(s, 1);
  }
  return null;
}

function resolveDraw4(
  s: GameState,
  actorIndex: number,
  challenge: boolean,
  events: GameEvent[],
  rng: Rng,
): ActionError | null {
  if (s.phase !== 'challenge' || !s.draw4) return 'WRONG_PHASE';
  const info = s.draw4;
  const player = s.players[actorIndex]!;
  s.draw4 = null;
  s.phase = 'turn';
  if (!challenge) {
    drawCards(s, actorIndex, 4, events, rng);
    events.push({ type: 'skipped', playerId: player.id });
    endTurn(s, 1);
    return null;
  }
  const offenderIndex = s.players.findIndex((p) => p.id === info.playerId);
  events.push({ type: 'challenge', playerId: player.id, targetId: info.playerId, success: info.wasIllegal });
  if (info.wasIllegal) {
    // The offender takes the four cards; the challenger plays normally.
    drawCards(s, offenderIndex, 4, events, rng);
  } else {
    drawCards(s, actorIndex, 6, events, rng);
    events.push({ type: 'skipped', playerId: player.id });
    endTurn(s, 1);
  }
  return null;
}

function timeout(s: GameState, actorIndex: number, events: GameEvent[], rng: Rng): ActionError | null {
  const playerId = s.players[actorIndex]!.id;
  events.push({ type: 'timeout', playerId });
  switch (s.phase) {
    case 'turn':
      return draw(s, actorIndex, events, rng, true);
    case 'drawnCard':
      s.drawnCardId = null;
      s.phase = 'turn';
      events.push({ type: 'passed', playerId });
      endTurn(s, 1);
      return null;
    case 'chooseColor': {
      const color = COLORS[Math.floor(rng() * COLORS.length)]!;
      s.currentColor = color;
      s.phase = 'turn';
      events.push({ type: 'colorChosen', playerId, color });
      return draw(s, actorIndex, events, rng, true);
    }
    case 'challenge':
      return resolveDraw4(s, actorIndex, false, events, rng);
    case 'finished':
      return 'GAME_FINISHED';
  }
}

function finish(s: GameState, winnerIndex: number, events: GameEvent[]): void {
  const winner = s.players[winnerIndex]!;
  s.phase = 'finished';
  s.winnerId = winner.id;
  s.unoVulnerableId = null;
  s.winnerPoints = s.players.reduce((sum, p) => sum + p.hand.reduce((acc, c) => acc + cardPoints(c), 0), 0);
  events.push({ type: 'gameOver', winnerId: winner.id, points: s.winnerPoints });
}

function endTurn(s: GameState, steps: number): void {
  s.phase = 'turn';
  s.drawnCardId = null;
  s.currentPlayerIndex = nextIndex(s, s.currentPlayerIndex, steps);
}

function nextIndex(s: GameState, from: number, steps: number): number {
  const n = s.players.length;
  return (((from + s.direction * steps) % n) + n) % n;
}

/** Draws up to `count` cards, reshuffling the discard pile into the deck when needed. */
function drawCards(s: GameState, playerIndex: number, count: number, events: GameEvent[], rng: Rng): Card[] {
  const player = s.players[playerIndex]!;
  const drawn: Card[] = [];
  for (let i = 0; i < count; i++) {
    if (s.drawPile.length === 0) {
      if (s.discardPile.length <= 1) break;
      const top = s.discardPile.pop()!;
      s.drawPile = shuffle(s.discardPile, rng);
      s.discardPile = [top];
      events.push({ type: 'deckReshuffled' });
    }
    const card = s.drawPile.pop()!;
    player.hand.push(card);
    drawn.push(card);
  }
  if (drawn.length > 0) {
    player.unoCalled = false;
    if (s.unoVulnerableId === player.id) s.unoVulnerableId = null;
    events.push({ type: 'drew', playerId: player.id, count: drawn.length });
  }
  return drawn;
}
