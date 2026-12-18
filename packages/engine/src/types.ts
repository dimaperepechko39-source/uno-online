export const COLORS = ['red', 'yellow', 'green', 'blue'] as const;
export type Color = (typeof COLORS)[number];

export type CardKind = 'number' | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4';

export interface Card {
  /** Unique within one deck, e.g. "red-7-a" or "wild4-2". */
  id: string;
  kind: CardKind;
  /** null for wild and wild4. */
  color: Color | null;
  /** 0..9 for number cards, null otherwise. */
  value: number | null;
}

export type Direction = 1 | -1;

/**
 * What the game is waiting for.
 * - turn: the current player plays a card or draws.
 * - drawnCard: the current player drew a playable card and may play it or pass.
 * - chooseColor: the first card of the game was a Wild, the first player picks a colour.
 * - challenge: a Wild Draw Four was played; the current player accepts or challenges it.
 * - finished: someone emptied their hand.
 */
export type Phase = 'turn' | 'drawnCard' | 'chooseColor' | 'challenge' | 'finished';

export interface GameConfig {
  initialHandSize: number;
  /** Cards drawn by a player caught without calling UNO. */
  unoPenalty: number;
}

export const DEFAULT_CONFIG: GameConfig = {
  initialHandSize: 7,
  unoPenalty: 2,
};

export interface PlayerState {
  id: string;
  hand: Card[];
  /** The player declared UNO for their current (or upcoming) last card. */
  unoCalled: boolean;
}

export interface Draw4Info {
  /** Who played the Wild Draw Four. */
  playerId: string;
  /** Active colour before the +4 was played (used to judge a challenge). */
  previousColor: Color;
  /** Whether the player held a card of previousColor when playing it (illegal play). */
  wasIllegal: boolean;
}

export interface GameState {
  /** Increments on every accepted action. Clients send it back to avoid double moves. */
  seq: number;
  config: GameConfig;
  players: PlayerState[];
  drawPile: Card[];
  /** Last element is the top card. */
  discardPile: Card[];
  currentColor: Color;
  currentPlayerIndex: number;
  direction: Direction;
  phase: Phase;
  /** Card id the current player has just drawn and may still play (phase drawnCard). */
  drawnCardId: string | null;
  /** Pending Wild Draw Four (phase challenge). */
  draw4: Draw4Info | null;
  /** Player who ended with one card without calling UNO and can still be caught. */
  unoVulnerableId: string | null;
  winnerId: string | null;
  /** Points scored by the winner: sum of the cards left in other hands. */
  winnerPoints: number;
}

export type GameAction =
  | { type: 'play'; playerId: string; cardId: string; chosenColor?: Color; callUno?: boolean }
  | { type: 'draw'; playerId: string }
  | { type: 'pass'; playerId: string }
  | { type: 'chooseColor'; playerId: string; color: Color }
  | { type: 'acceptDraw4'; playerId: string }
  | { type: 'challengeDraw4'; playerId: string }
  | { type: 'callUno'; playerId: string }
  | { type: 'catchUno'; playerId: string; targetId: string }
  | { type: 'timeout'; playerId: string };

export type GameEvent =
  | { type: 'played'; playerId: string; card: Card; chosenColor?: Color }
  | { type: 'drew'; playerId: string; count: number }
  | { type: 'passed'; playerId: string }
  | { type: 'skipped'; playerId: string }
  | { type: 'reversed'; direction: Direction }
  | { type: 'colorChosen'; playerId: string; color: Color }
  | { type: 'challenge'; playerId: string; targetId: string; success: boolean }
  | { type: 'unoCalled'; playerId: string }
  | { type: 'unoCaught'; playerId: string; targetId: string; penalty: number }
  | { type: 'deckReshuffled' }
  | { type: 'timeout'; playerId: string }
  | { type: 'gameOver'; winnerId: string; points: number };

export type ActionError =
  | 'GAME_FINISHED'
  | 'NOT_YOUR_TURN'
  | 'UNKNOWN_PLAYER'
  | 'WRONG_PHASE'
  | 'CARD_NOT_IN_HAND'
  | 'CARD_NOT_PLAYABLE'
  | 'COLOR_REQUIRED'
  | 'ONLY_DRAWN_CARD'
  | 'CANNOT_CALL_UNO'
  | 'CANNOT_CATCH'
  | 'STALE_SEQ';

export type ActionResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; error: ActionError };

/** Random source returning a float in [0, 1). */
export type Rng = () => number;
