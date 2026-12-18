import { currentPlayerId, playableCardIds } from './game';
import { COLORS, type Card, type Color, type GameAction, type GameState } from './types';

/** Colour the bot holds most of (ties go to the first in COLORS). */
function favouriteColor(hand: Card[]): Color {
  let best: Color = COLORS[0];
  let bestCount = -1;
  for (const color of COLORS) {
    const count = hand.filter((c) => c.color === color).length;
    if (count > bestCount) {
      best = color;
      bestCount = count;
    }
  }
  return best;
}

const PRIORITY: Record<Card['kind'], number> = {
  draw2: 0,
  skip: 1,
  reverse: 2,
  number: 3,
  wild: 4,
  wild4: 5,
};

/**
 * A simple, honest bot: plays coloured cards first, keeps wilds for later,
 * never plays an illegal +4, always calls UNO. Returns null when it has nothing to do.
 */
export function chooseBotAction(state: GameState, botId: string): GameAction | null {
  if (state.phase === 'finished' || currentPlayerId(state) !== botId) return null;
  const me = state.players.find((p) => p.id === botId)!;

  switch (state.phase) {
    case 'chooseColor':
      return { type: 'chooseColor', playerId: botId, color: favouriteColor(me.hand) };
    case 'challenge':
      return { type: 'acceptDraw4', playerId: botId };
    case 'drawnCard': {
      const card = me.hand.find((c) => c.id === state.drawnCardId)!;
      if (card.kind === 'wild4' && me.hand.some((c) => c.color === state.currentColor)) {
        return { type: 'pass', playerId: botId };
      }
      return playAction(botId, card, me.hand);
    }
    case 'turn': {
      const playable = playableCardIds(state, botId)
        .map((id) => me.hand.find((c) => c.id === id)!)
        .filter((c) => c.kind !== 'wild4' || !me.hand.some((h) => h.color === state.currentColor));
      if (playable.length === 0) return { type: 'draw', playerId: botId };
      playable.sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind]);
      return playAction(botId, playable[0]!, me.hand);
    }
  }
}

function playAction(botId: string, card: Card, hand: Card[]): GameAction {
  const rest = hand.filter((c) => c.id !== card.id);
  const isWild = card.kind === 'wild' || card.kind === 'wild4';
  return {
    type: 'play',
    playerId: botId,
    cardId: card.id,
    chosenColor: isWild ? favouriteColor(rest) : undefined,
    callUno: hand.length === 2,
  };
}
