import { currentPlayerId, playableCardIds, topCard } from './game';
import type { Card, Color, Direction, GameState, Phase } from './types';

export interface PublicPlayer {
  id: string;
  cardCount: number;
  unoCalled: boolean;
}

/**
 * What one player is allowed to see. The server sends only this to a client:
 * other players' cards and the deck order never leave the server.
 */
export interface PlayerView {
  seq: number;
  viewerId: string;
  hand: Card[];
  playableCardIds: string[];
  players: PublicPlayer[];
  topCard: Card;
  /** The last few cards of the discard pile, oldest first (public information). */
  discardTop: Card[];
  currentColor: Color;
  currentPlayerId: string;
  direction: Direction;
  phase: Phase;
  drawPileCount: number;
  /** Only set for the viewer when they just drew a playable card. */
  drawnCardId: string | null;
  /** Who played the pending Wild Draw Four. */
  draw4PlayerId: string | null;
  unoVulnerableId: string | null;
  winnerId: string | null;
  winnerPoints: number;
  /** Hands of everyone, revealed only once the game is over. */
  finalHands: Record<string, Card[]> | null;
}

export function getPlayerView(state: GameState, viewerId: string): PlayerView {
  const viewer = state.players.find((p) => p.id === viewerId);
  if (!viewer) throw new Error(`Unknown player ${viewerId}`);
  const current = currentPlayerId(state);
  const finished = state.phase === 'finished';
  return {
    seq: state.seq,
    viewerId,
    hand: viewer.hand.map((c) => ({ ...c })),
    playableCardIds: playableCardIds(state, viewerId),
    players: state.players.map((p) => ({ id: p.id, cardCount: p.hand.length, unoCalled: p.unoCalled })),
    topCard: { ...topCard(state) },
    discardTop: state.discardPile.slice(-6).map((c) => ({ ...c })),
    currentColor: state.currentColor,
    currentPlayerId: current,
    direction: state.direction,
    phase: state.phase,
    drawPileCount: state.drawPile.length,
    drawnCardId: current === viewerId ? state.drawnCardId : null,
    draw4PlayerId: state.draw4?.playerId ?? null,
    unoVulnerableId: state.unoVulnerableId,
    winnerId: state.winnerId,
    winnerPoints: state.winnerPoints,
    finalHands: finished ? Object.fromEntries(state.players.map((p) => [p.id, p.hand.map((c) => ({ ...c }))])) : null,
  };
}
