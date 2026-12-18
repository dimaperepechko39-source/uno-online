'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyAction,
  chooseBotAction,
  createGame,
  currentPlayerId,
  getPlayerView,
  playableCardIds,
  type GameEvent,
  type GameAction,
  type GameState,
} from '@uno/engine';
import { getSocket } from '@/lib/realtime/client';
import type { ClientAction } from '@/lib/realtime/protocol';
import { format, type Locale, type Messages } from '@/lib/i18n';
import type { CardBackStyle } from './UnoCard';
import { GameTable, useDealing, useEventLog, type TableState } from './game/GameTable';

const HUMAN = 'you';
const TURN_SECONDS = 30;
const BOT_DELAY_MS = 900;
const BOT_CATCH_DELAY_MS = 600;
/** How often a bot "forgets" to call UNO, so the human has someone to catch. */
const BOT_FORGET_UNO = 0.25;
const BOT_CATCH_CHANCE = 0.6;

function playerName(id: string, m: Messages): string {
  if (id === HUMAN) return m.game.you;
  return format(m.game.bot, { n: id.replace('bot', '') });
}

function newGame(players: number): GameState {
  const ids = [HUMAN, ...Array.from({ length: players - 1 }, (_, i) => `bot${i + 1}`)];
  return createGame({ playerIds: ids });
}

function toTable(g: GameState, m: Messages): TableState {
  return {
    seats: g.players.map((p) => ({ id: p.id, name: playerName(p.id, m), cardCount: p.hand.length, unoCalled: p.unoCalled })),
    hand: g.players.find((p) => p.id === HUMAN)!.hand,
    playableCardIds: playableCardIds(g, HUMAN),
    discardTop: g.discardPile.slice(-6),
    currentColor: g.currentColor,
    direction: g.direction,
    currentPlayerId: currentPlayerId(g),
    phase: g.phase,
    drawnCardId: g.drawnCardId,
    draw4PlayerId: g.draw4?.playerId ?? null,
    unoVulnerableId: g.unoVulnerableId,
    winnerId: g.winnerId,
    winnerPoints: g.winnerPoints,
    drawPileCount: g.drawPile.length,
  };
}

/** Practice game against bots; everything runs in the browser. */
export function DemoGame({
  locale,
  m,
  streamerMode = false,
  sound = true,
  relay = false,
  cardBack = 'classic',
}: {
  cardBack?: CardBackStyle;
  locale: Locale;
  m: Messages;
  streamerMode?: boolean;
  sound?: boolean;
  /** Signed in: show this demo on the player's OBS overlay too. */
  relay?: boolean;
}) {
  const [playerCount, setPlayerCount] = useState(4);
  const [game, setGame] = useState<GameState | null>(null);
  const [gameNo, setGameNo] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TURN_SECONDS);
  const gameRef = useRef<GameState | null>(null);
  const events = useEventLog(m, (id) => (id === HUMAN ? m.game.youInLog : playerName(id, m)));
  const dealing = useDealing(game ? `demo-${gameNo}` : null, (game?.players.length ?? 0) * 7);
  const pushEvents = events.push;
  const resetLog = events.reset;
  const pendingEvents = useRef<GameEvent[]>([]);

  // Signed-in players see the demo on their OBS overlay as well (without their cards).
  useEffect(() => {
    if (!relay || !game) return;
    const events = pendingEvents.current;
    pendingEvents.current = [];
    const view = getPlayerView(game, HUMAN);
    const humanTurn = game.phase !== 'finished' && currentPlayerId(game) === HUMAN;
    getSocket().emit('demo:update', {
      snapshot: {
        gameId: `demo-${gameNo}`,
        view: { ...view, hand: [], playableCardIds: [], drawnCardId: null },
        players: game.players.map((p) => ({ id: p.id, nickname: playerName(p.id, m), image: null })),
        msLeft: humanTurn ? TURN_SECONDS * 1000 : null,
      },
      events,
    });
  }, [relay, game, gameNo, m]);

  useEffect(() => {
    if (!relay) return;
    return () => {
      getSocket().emit('demo:update', null);
    };
  }, [relay]);

  const dispatch = useCallback(
    (action: GameAction): boolean => {
      const current = gameRef.current;
      if (!current) return false;
      const result = applyAction(current, action);
      if (!result.ok) {
        console.warn('Action rejected', action, result.error);
        return false;
      }
      gameRef.current = result.state;
      pendingEvents.current.push(...result.events);
      setGame(result.state);
      pushEvents(result.events);
      return true;
    },
    [pushEvents],
  );

  const start = useCallback(
    (players: number) => {
      const g = newGame(players);
      gameRef.current = g;
      pendingEvents.current = [];
      resetLog();
      setGame(g);
      setGameNo((n) => n + 1);
    },
    [resetLog],
  );

  // Random deal only on the client, so server and client HTML match.
  useEffect(() => {
    start(4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = game ? currentPlayerId(game) : null;
  const myTurn = current === HUMAN && game?.phase !== 'finished';

  // Bots move after a short pause.
  useEffect(() => {
    if (!game || dealing || game.phase === 'finished' || !current || current === HUMAN) return;
    const timer = setTimeout(() => {
      const g = gameRef.current;
      if (!g) return;
      let action = chooseBotAction(g, currentPlayerId(g));
      if (!action) return;
      if (action.type === 'play' && action.callUno && Math.random() < BOT_FORGET_UNO) action = { ...action, callUno: false };
      dispatch(action);
    }, BOT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [game, current, dispatch, dealing]);

  // Bots may catch the human who forgot to call UNO.
  useEffect(() => {
    if (!game || game.unoVulnerableId !== HUMAN) return;
    const timer = setTimeout(() => {
      const g = gameRef.current;
      if (!g || g.unoVulnerableId !== HUMAN || Math.random() > BOT_CATCH_CHANCE) return;
      const catcher = g.players.find((p) => p.id !== HUMAN)!;
      dispatch({ type: 'catchUno', playerId: catcher.id, targetId: HUMAN });
    }, BOT_CATCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [game, dispatch]);

  // Turn timer for the human.
  useEffect(() => {
    if (!myTurn || dealing) return;
    const deadline = Date.now() + TURN_SECONDS * 1000;
    setTimeLeft(TURN_SECONDS);
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setTimeLeft(left);
      if (left === 0) {
        clearInterval(timer);
        dispatch({ type: 'timeout', playerId: HUMAN });
      }
    }, 250);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTurn, game?.seq, dispatch, dealing]);

  if (!game) return <div className="demo loading">…</div>;

  const onAction = (a: ClientAction) => dispatch({ ...a, playerId: HUMAN } as GameAction);

  return (
    <GameTable
      feedback={{ sound, notify: false }}
      m={m}
      meId={HUMAN}
      table={toTable(game, m)}
      log={events.log}
      playedBy={events.playedBy}
      dealing={dealing}
      timeLeft={myTurn ? timeLeft : null}
      streamerMode={streamerMode}
      cardBack={cardBack}
      onAction={onAction}
      toolbar={
        <>
          <label>
            {m.game.players}:{' '}
            <select value={playerCount} onChange={(e) => setPlayerCount(Number(e.target.value))}>
              {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <button className="btn btn-small" onClick={() => start(playerCount)}>
            {m.game.newGame}
          </button>
          <span className="muted small">{m.game.demoNote}</span>
        </>
      }
      resultActions={
        <>
          <button className="btn btn-primary" onClick={() => start(playerCount)}>
            {m.game.playAgain}
          </button>
          <a className="btn" href={`/${locale}`}>
            {m.game.toHome}
          </a>
        </>
      }
    />
  );
}
