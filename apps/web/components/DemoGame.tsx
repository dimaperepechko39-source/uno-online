'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  COLORS,
  applyAction,
  chooseBotAction,
  createGame,
  currentPlayerId,
  playableCardIds,
  topCard,
  type Card,
  type Color,
  type GameAction,
  type GameEvent,
  type GameState,
} from '@uno/engine';
import { CardBack, COLOR_HEX, UnoCard } from './UnoCard';
import { cardName } from '@/lib/cardName';
import { format, getMessages, type Locale, type Messages } from '@/lib/i18n';

const HUMAN = 'you';
const TURN_SECONDS = 30;
const BOT_DELAY_MS = 900;
const BOT_CATCH_DELAY_MS = 600;
/** How often a bot "forgets" to call UNO, so the human has someone to catch. */
const BOT_FORGET_UNO = 0.25;
const BOT_CATCH_CHANCE = 0.6;

const KIND_ORDER: Record<Card['kind'], number> = { number: 0, skip: 1, reverse: 2, draw2: 3, wild: 4, wild4: 5 };

function sortHand(hand: Card[]): Card[] {
  const colorIndex = (c: Card) => (c.color ? COLORS.indexOf(c.color) : 9);
  return hand
    .slice()
    .sort((a, b) => colorIndex(a) - colorIndex(b) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (a.value ?? 0) - (b.value ?? 0));
}

function playerName(id: string, m: Messages): string {
  if (id === HUMAN) return m.game.you;
  return format(m.game.bot, { n: id.replace('bot', '') });
}

function describe(e: GameEvent, m: Messages): string | null {
  const ev = m.game.events;
  const n = (id: string) => (id === HUMAN ? m.game.youInLog : playerName(id, m));
  switch (e.type) {
    case 'played': {
      const card = cardName(e.card, m) + (e.chosenColor ? ` → ${m.colors[e.chosenColor]}` : '');
      return format(ev.played, { name: n(e.playerId), card });
    }
    case 'drew':
      return format(ev.drew, { name: n(e.playerId), count: e.count });
    case 'passed':
      return null;
    case 'skipped':
      return format(ev.skipped, { name: n(e.playerId) });
    case 'reversed':
      return ev.reversed;
    case 'colorChosen':
      return format(ev.colorChosen, { name: n(e.playerId), color: m.colors[e.color] });
    case 'challenge':
      return format(e.success ? ev.challengeOk : ev.challengeFail, { name: n(e.playerId) });
    case 'unoCalled':
      return format(ev.unoCalled, { name: n(e.playerId) });
    case 'unoCaught':
      return format(ev.unoCaught, { name: n(e.playerId), target: n(e.targetId), penalty: e.penalty });
    case 'deckReshuffled':
      return ev.deckReshuffled;
    case 'timeout':
      return format(ev.timeout, { name: n(e.playerId) });
    case 'gameOver':
      return format(ev.gameOver, { name: n(e.winnerId), points: e.points });
  }
}

/** Stable pseudo-random numbers from a card id, so a card keeps its tilt on the pile. */
function hashOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

function pileStyle(id: string): Record<string, string> {
  const h = hashOf(id);
  const rot = (h % 51) - 25; // -25..25 deg
  const dx = ((h >>> 8) % 17) - 8; // -8..8 px
  const dy = ((h >>> 16) % 13) - 6;
  return { '--rot': `${rot}deg`, '--dx': `${dx}px`, '--dy': `${dy}px` };
}

/** How long a freshly drawn card keeps its "fly in" class. */
const NEW_CARD_MS = 700;
const DEAL_STEP_MS = 70;

function newGame(players: number): GameState {
  const ids = [HUMAN, ...Array.from({ length: players - 1 }, (_, i) => `bot${i + 1}`)];
  return createGame({ playerIds: ids });
}

export function DemoGame({ locale, streamerMode = false }: { locale: Locale; streamerMode?: boolean }) {
  const m = getMessages(locale);
  const [playerCount, setPlayerCount] = useState(4);
  const [game, setGame] = useState<GameState | null>(null);
  const [log, setLog] = useState<{ id: number; text: string }[]>([]);
  const [colorPickFor, setColorPickFor] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(TURN_SECONDS);
  const [dealing, setDealing] = useState(false);
  const gameRef = useRef<GameState | null>(null);
  const logId = useRef(0);
  /** Who put each card on the pile, to fly it in from the right seat. */
  const playedBy = useRef(new Map<string, string>());
  /** When each card first appeared in the human hand. */
  const seenAt = useRef(new Map<string, number>());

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
      for (const e of result.events) if (e.type === 'played') playedBy.current.set(e.card.id, e.playerId);
      setGame(result.state);
      const lines = result.events
        .map((e) => describe(e, m))
        .filter((t): t is string => t !== null)
        .map((text) => ({ id: ++logId.current, text }));
      if (lines.length) setLog((old) => [...lines.reverse(), ...old].slice(0, 40));
      return true;
    },
    [m],
  );

  const start = useCallback((players: number) => {
    const g = newGame(players);
    gameRef.current = g;
    playedBy.current.clear();
    seenAt.current.clear();
    const now = Date.now();
    for (const c of g.players[0]!.hand) seenAt.current.set(c.id, now);
    setGame(g);
    setLog([]);
    setColorPickFor(null);
    setDealing(true);
  }, []);

  // The deal animation: cards go out one at a time around the table.
  useEffect(() => {
    if (!dealing || !game) return;
    const total = game.players.length * game.config.initialHandSize;
    const timer = setTimeout(() => setDealing(false), total * DEAL_STEP_MS + 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dealing]);

  // Random deal only on the client, so server and client HTML match.
  useEffect(() => {
    start(playerCount);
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
      if (action.type === 'play' && action.callUno && Math.random() < BOT_FORGET_UNO) {
        action = { ...action, callUno: false };
      }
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
    if (!myTurn || !game || dealing) return;
    const deadline = Date.now() + TURN_SECONDS * 1000;
    setTimeLeft(TURN_SECONDS);
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setTimeLeft(left);
      if (left === 0) {
        clearInterval(timer);
        setColorPickFor(null);
        dispatch({ type: 'timeout', playerId: HUMAN });
      }
    }, 250);
    return () => clearInterval(timer);
    // Restart whenever the state changes while it is still our move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTurn, game?.seq, dispatch, dealing]);

  const me = game?.players.find((p) => p.id === HUMAN);
  const hand = useMemo(() => (me ? sortHand(me.hand) : []), [me]);
  const playable = useMemo(() => new Set(game ? playableCardIds(game, HUMAN) : []), [game]);

  if (!game || !me) return <div className="demo loading">…</div>;

  const top = topCard(game);
  const now = Date.now();
  for (const c of me.hand) if (!seenAt.current.has(c.id)) seenAt.current.set(c.id, now);
  const pile = game.discardPile.slice(-6);
  const n = game.players.length;
  const seatOf = (id: string) => game.players.findIndex((p) => p.id === id);
  /** Where a card played by this player flies in from, relative to the pile. */
  const flyFrom = (id: string | undefined): Record<string, string> => {
    if (!id || id === HUMAN) return { '--from-x': '0px', '--from-y': '320px' };
    const k = seatOf(id) - 1; // opponent index
    const x = (k - (n - 2) / 2) * 140;
    return { '--from-x': `${x}px`, '--from-y': '-240px' };
  };
  /** Deal order: one card per player per round, starting with the first bot. */
  const dealDelay = (seat: number, index: number) => (index * n + ((seat - 1 + n) % n)) * DEAL_STEP_MS;
  const opponents = game.players.filter((p) => p.id !== HUMAN);
  const canDraw = myTurn && game.phase === 'turn';
  const canKeep = myTurn && game.phase === 'drawnCard';
  const canCallUno =
    !me.unoCalled &&
    (me.hand.length === 1 || (me.hand.length === 2 && myTurn && (game.phase === 'turn' || game.phase === 'drawnCard')));
  const catchable = game.unoVulnerableId && game.unoVulnerableId !== HUMAN ? game.unoVulnerableId : null;
  const choosingColor = colorPickFor !== null || (myTurn && game.phase === 'chooseColor');
  const facingDraw4 = myTurn && game.phase === 'challenge';

  const onCardClick = (card: Card) => {
    if (!myTurn || !playable.has(card.id)) return;
    if (card.kind === 'wild' || card.kind === 'wild4') {
      setColorPickFor(card.id);
      return;
    }
    dispatch({ type: 'play', playerId: HUMAN, cardId: card.id });
  };

  const onColor = (color: Color) => {
    if (colorPickFor) {
      dispatch({ type: 'play', playerId: HUMAN, cardId: colorPickFor, chosenColor: color });
      setColorPickFor(null);
    } else {
      dispatch({ type: 'chooseColor', playerId: HUMAN, color });
    }
  };

  const winner = game.winnerId;

  return (
    <div className="demo">
      <div className="demo-toolbar">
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
      </div>

      <div className="table-wrap">
        <div className="table">
          <div className={`opponents${opponents.length > 4 ? ' many' : ''}`}>
            {opponents.map((p) => (
              <div key={p.id} className={`opponent${current === p.id ? ' active' : ''}`}>
                <div className="avatar" aria-hidden="true">
                  {playerName(p.id, m).slice(-1)}
                </div>
                <div className="opponent-name">{playerName(p.id, m)}</div>
                <div className="mini-hand" aria-label={format(m.game.cards, { n: p.hand.length })}>
                  {p.hand.slice(0, 10).map((c, i) => (
                    <span
                      key={c.id}
                      className={dealing ? 'mini-card dealing' : 'mini-card'}
                      style={dealing ? { animationDelay: `${dealDelay(seatOf(p.id), i)}ms` } : undefined}
                    >
                      <CardBack width={22} />
                    </span>
                  ))}
                </div>
                <div className="count">{format(m.game.cards, { n: p.hand.length })}</div>
                {p.hand.length === 1 && p.unoCalled && <div className="uno-badge">UNO</div>}
              </div>
            ))}
          </div>

          <div className="center">
            <button className="deck" onClick={() => canDraw && dispatch({ type: 'draw', playerId: HUMAN })} disabled={!canDraw} aria-label={m.game.draw}>
              <CardBack width={86} />
              <span className="deck-count">{game.drawPile.length}</span>
            </button>
            <div className="discard" style={{ '--table-color': COLOR_HEX[game.currentColor] } as CSSProperties}>
              <div className={`discard-ring ${game.direction === 1 ? 'cw' : 'ccw'}`} aria-hidden="true" />
              {pile.map((c) => (
                <div
                  key={c.id}
                  className={`pile-card${c.id === top.id ? ' top' : ''}${playedBy.current.has(c.id) ? ' flown' : ''}`}
                  style={{ ...pileStyle(c.id), ...flyFrom(playedBy.current.get(c.id)) } as CSSProperties}
                >
                  <UnoCard card={c} width={96} title={c.id === top.id ? cardName(c, m) : undefined} />
                </div>
              ))}
            </div>
            <div className="info">
              <div className="color-dot" style={{ background: COLOR_HEX[game.currentColor] }} title={m.game.activeColor} />
              <div className={`direction ${game.direction === 1 ? 'cw' : 'ccw'}`} title={m.game.direction}>
                {game.direction === 1 ? '↻' : '↺'}
              </div>
              <div className="small">{game.direction === 1 ? m.game.clockwise : m.game.counterClockwise}</div>
            </div>
          </div>

          <div className="status">
            {game.phase === 'finished' ? null : myTurn ? (
              <strong>
                {m.game.yourTurn} · {format(m.game.timer, { s: timeLeft })}
              </strong>
            ) : (
              <span>{format(m.game.turnOf, { name: playerName(current!, m) })}</span>
            )}
          </div>

          <div className="actions">
            <button className="btn" disabled={!canDraw} onClick={() => dispatch({ type: 'draw', playerId: HUMAN })}>
              {m.game.draw}
            </button>
            {canKeep && (
              <button className="btn" onClick={() => dispatch({ type: 'pass', playerId: HUMAN })}>
                {m.game.keep}
              </button>
            )}
            <button className="btn btn-uno" disabled={!canCallUno} onClick={() => dispatch({ type: 'callUno', playerId: HUMAN })}>
              {m.game.uno}
            </button>
            {catchable && (
              <button className="btn btn-catch" onClick={() => dispatch({ type: 'catchUno', playerId: HUMAN, targetId: catchable })}>
                {format(m.game.catchUno, { name: playerName(catchable, m) })}
              </button>
            )}
          </div>

          <div className={`hand${myTurn ? ' my-turn' : ''}${streamerMode ? ' streamer' : ''}`}>
            {hand.map((c, i) => {
              const ok = myTurn && playable.has(c.id);
              const fresh = !dealing && now - (seenAt.current.get(c.id) ?? 0) < NEW_CARD_MS;
              return (
                <button
                  key={c.id}
                  style={dealing ? { animationDelay: `${dealDelay(0, i)}ms` } : undefined}
                  className={`hand-card${ok ? ' playable' : ''}${c.id === game.drawnCardId ? ' drawn' : ''}${dealing ? ' dealing' : ''}${fresh ? ' fresh' : ''}`}
                  onClick={() => onCardClick(c)}
                  disabled={!ok}
                  aria-label={cardName(c, m)}
                >
                  <span className="face">
                    <UnoCard card={c} width={84} />
                  </span>
                  {streamerMode && (
                    <span className="back">
                      <CardBack width={84} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {me.unoCalled && me.hand.length === 1 && <div className="uno-badge me">UNO</div>}
        </div>

        <aside className="log">
          <h2>{m.game.log}</h2>
          <ol>
            {log.map((l) => (
              <li key={l.id}>{l.text}</li>
            ))}
          </ol>
        </aside>
      </div>

      {choosingColor && (
        <div className="modal" role="dialog" aria-label={m.game.chooseColor}>
          <div className="modal-box">
            <h2>{m.game.chooseColor}</h2>
            <div className="color-choices">
              {COLORS.map((c) => (
                <button key={c} className="color-choice" style={{ background: COLOR_HEX[c] }} onClick={() => onColor(c)}>
                  {m.colors[c]}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {facingDraw4 && (
        <div className="modal" role="dialog">
          <div className="modal-box">
            <h2>{format(m.game.draw4Title, { name: playerName(game.draw4!.playerId, m) })}</h2>
            <p className="small">{m.game.challengeHint}</p>
            <div className="modal-actions">
              <button className="btn btn-primary" onClick={() => dispatch({ type: 'acceptDraw4', playerId: HUMAN })}>
                {m.game.accept}
              </button>
              <button className="btn" onClick={() => dispatch({ type: 'challengeDraw4', playerId: HUMAN })}>
                {m.game.challenge}
              </button>
            </div>
          </div>
        </div>
      )}

      {winner && (
        <div className="modal" role="dialog">
          <div className="modal-box result">
            <h2>{winner === HUMAN ? m.game.youWon : format(m.game.winner, { name: playerName(winner, m) })}</h2>
            <p>{format(m.game.points, { points: game.winnerPoints })}</p>
            <table>
              <thead>
                <tr>
                  <th />
                  <th>{m.game.cardsLeft}</th>
                </tr>
              </thead>
              <tbody>
                {game.players.map((p) => (
                  <tr key={p.id} className={p.id === winner ? 'win' : undefined}>
                    <td>{playerName(p.id, m)}</td>
                    <td>{p.hand.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="btn btn-primary" onClick={() => start(playerCount)}>
              {m.game.playAgain}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
