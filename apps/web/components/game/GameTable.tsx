'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { enableNotifications, useGameFeedback } from './feedback';
import { FullscreenButton } from './FullscreenButton';
import { COLORS, type Card, type Color, type Direction, type GameEvent, type Phase } from '@uno/engine';
import type { ClientAction } from '@/lib/realtime/protocol';
import { cardName } from '@/lib/cardName';
import { format, type Messages } from '@/lib/i18n';
import { Avatar } from '../Avatar';
import { CardBack, COLOR_HEX, UnoCard, type CardBackStyle } from '../UnoCard';

export interface TableSeat {
  id: string;
  name: string;
  image?: string | null;
  cardCount: number;
  unoCalled: boolean;
  /** undefined: not shown (demo). */
  online?: boolean;
}

export interface TableState {
  seats: TableSeat[];
  hand: Card[];
  playableCardIds: string[];
  discardTop: Card[];
  currentColor: Color;
  direction: Direction;
  currentPlayerId: string;
  phase: Phase;
  drawnCardId: string | null;
  draw4PlayerId: string | null;
  unoVulnerableId: string | null;
  winnerId: string | null;
  winnerPoints: number;
  drawPileCount: number;
}

export interface LogLine {
  id: number;
  text: string;
}

const KIND_ORDER: Record<Card['kind'], number> = { number: 0, skip: 1, reverse: 2, draw2: 3, wild: 4, wild4: 5 };
const NEW_CARD_MS = 700;
export const DEAL_STEP_MS = 70;

function sortHand(hand: Card[]): Card[] {
  const colorIndex = (c: Card) => (c.color ? COLORS.indexOf(c.color) : 9);
  return hand
    .slice()
    .sort((a, b) => colorIndex(a) - colorIndex(b) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (a.value ?? 0) - (b.value ?? 0));
}

/** Stable pseudo-random numbers from a card id, so a card keeps its tilt on the pile. */
function hashOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

function pileStyle(id: string): Record<string, string> {
  const h = hashOf(id);
  return {
    '--rot': `${(h % 51) - 25}deg`,
    '--dx': `${((h >>> 8) % 17) - 8}px`,
    '--dy': `${((h >>> 16) % 13) - 6}px`,
  };
}

/** Turns engine events into log lines. */
export function describeEvent(e: GameEvent, m: Messages, name: (id: string) => string): string | null {
  const ev = m.game.events;
  switch (e.type) {
    case 'played': {
      const card = cardName(e.card, m) + (e.chosenColor ? ` → ${m.colors[e.chosenColor]}` : '');
      return format(ev.played, { name: name(e.playerId), card });
    }
    case 'drew':
      return format(ev.drew, { name: name(e.playerId), count: e.count });
    case 'passed':
      return null;
    case 'skipped':
      return format(ev.skipped, { name: name(e.playerId) });
    case 'reversed':
      return ev.reversed;
    case 'colorChosen':
      return format(ev.colorChosen, { name: name(e.playerId), color: m.colors[e.color] });
    case 'challenge':
      return format(e.success ? ev.challengeOk : ev.challengeFail, { name: name(e.playerId) });
    case 'unoCalled':
      return format(ev.unoCalled, { name: name(e.playerId) });
    case 'unoCaught':
      return format(ev.unoCaught, { name: name(e.playerId), target: name(e.targetId), penalty: e.penalty });
    case 'deckReshuffled':
      return ev.deckReshuffled;
    case 'timeout':
      return format(ev.timeout, { name: name(e.playerId) });
    case 'gameOver':
      return format(ev.gameOver, { name: name(e.winnerId), points: e.points });
  }
}

/** Log lines and "who played which card" (for the fly-in animation), fed by game events. */
export function useEventLog(m: Messages, name: (id: string) => string) {
  const [log, setLog] = useState<LogLine[]>([]);
  const playedBy = useRef(new Map<string, string>());
  const nextId = useRef(0);
  const nameRef = useRef(name);
  nameRef.current = name;
  return useMemo(
    () => ({
      log,
      playedBy: playedBy.current,
      push(events: GameEvent[]) {
        for (const e of events) if (e.type === 'played') playedBy.current.set(e.card.id, e.playerId);
        const lines = events
          .map((e) => describeEvent(e, m, nameRef.current))
          .filter((t): t is string => t !== null)
          .map((text) => ({ id: ++nextId.current, text }));
        if (lines.length) setLog((old) => [...lines.reverse(), ...old].slice(0, 40));
      },
      reset() {
        playedBy.current.clear();
        setLog([]);
      },
    }),
    [log, m],
  );
}

/** True while the opening deal animation runs for a new game. */
export function useDealing(gameKey: string | null, cardsDealt: number) {
  const [dealing, setDealing] = useState(false);
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!gameKey || last.current === gameKey) return;
    last.current = gameKey;
    setDealing(true);
    const timer = setTimeout(() => setDealing(false), cardsDealt * DEAL_STEP_MS + 600);
    return () => clearTimeout(timer);
  }, [gameKey, cardsDealt]);
  return dealing;
}

/** Seconds left until a deadline (epoch ms on the server clock). */
export function useCountdown(deadline: number | null, clockOffset = 0): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (deadline === null) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [deadline]);
  if (deadline === null) return null;
  return Math.max(0, Math.ceil((deadline - (now + clockOffset)) / 1000));
}

export interface GameTableProps {
  m: Messages;
  meId: string;
  table: TableState;
  log: LogLine[];
  playedBy: Map<string, string>;
  dealing: boolean;
  timeLeft: number | null;
  streamerMode?: boolean;
  /** OBS overlay: never render the owner's cards, no controls. */
  overlay?: boolean;
  onAction?: (action: ClientAction) => void;
  toolbar?: ReactNode;
  /** Extra content of the result window (buttons). */
  resultActions?: ReactNode;
  /** Cards left per player when the game is over. */
  finalCounts?: Record<string, number> | null;
  /** Sounds and "your turn" notifications (player and admin settings). */
  feedback?: { sound: boolean; notify: boolean };
  /** The viewer's card back design. */
  cardBack?: CardBackStyle;
}

export function GameTable({
  m,
  meId,
  table,
  log,
  playedBy,
  dealing,
  timeLeft,
  streamerMode = false,
  overlay = false,
  onAction,
  toolbar,
  resultActions,
  finalCounts,
  feedback = { sound: false, notify: false },
  cardBack = 'classic',
}: GameTableProps) {
  const [colorPickFor, setColorPickFor] = useState<string | null>(null);
  const seenAt = useRef(new Map<string, number>());
  const t = table;
  const n = t.seats.length;
  const mySeat = Math.max(0, t.seats.findIndex((s) => s.id === meId));
  const me = t.seats[mySeat];
  // Opponents in turn order, starting after me.
  const opponents = Array.from({ length: n - 1 }, (_, i) => t.seats[(mySeat + 1 + i) % n]!);
  const nameOf = (id: string) => t.seats.find((s) => s.id === id)?.name ?? '?';
  const myTurn = !overlay && t.currentPlayerId === meId && t.phase !== 'finished';
  useGameFeedback(overlay ? null : t, meId, dealing, {
    ...feedback,
    notifyTitle: m.game.notifyTitle,
    notifyBody: m.game.notifyBody,
  });
  const [askNotify, setAskNotify] = useState(false);
  // The result window can be closed to look at the final table.
  const [hiddenResult, setHiddenResult] = useState<string | null>(null);
  const resultKey = t.winnerId ? `${t.winnerId}:${t.winnerPoints}:${t.seats.map((x) => x.cardCount).join(',')}` : null;
  useEffect(() => {
    setAskNotify(feedback.notify && !overlay && 'Notification' in window && Notification.permission === 'default');
  }, [feedback.notify, overlay]);
  const playable = useMemo(() => new Set(t.playableCardIds), [t.playableCardIds]);
  const hand = useMemo(() => sortHand(t.hand), [t.hand]);

  // A colour choice is only valid on our own move.
  useEffect(() => {
    if (!myTurn) setColorPickFor(null);
  }, [myTurn]);

  const now = Date.now();
  if (dealing) seenAt.current.clear();
  for (const c of hand) if (!seenAt.current.has(c.id)) seenAt.current.set(c.id, dealing ? 0 : now);

  const act = (a: ClientAction) => onAction?.(a);
  const canDraw = myTurn && t.phase === 'turn';
  const canKeep = myTurn && t.phase === 'drawnCard';
  const myCards = t.hand.length;
  const canCallUno =
    !overlay &&
    !!me &&
    !me.unoCalled &&
    t.phase !== 'finished' &&
    (myCards === 1 || (myCards === 2 && myTurn && (t.phase === 'turn' || t.phase === 'drawnCard')));
  const catchable = !overlay && t.unoVulnerableId && t.unoVulnerableId !== meId ? t.unoVulnerableId : null;
  const choosingColor = !overlay && (colorPickFor !== null || (myTurn && t.phase === 'chooseColor'));
  const facingDraw4 = myTurn && t.phase === 'challenge';
  const top = t.discardTop[t.discardTop.length - 1]!;

  const flyFrom = (id: string | undefined): Record<string, string> => {
    if (!id || id === meId) return { '--from-x': '0px', '--from-y': '320px' };
    const k = opponents.findIndex((o) => o.id === id);
    const x = (k - (opponents.length - 1) / 2) * 140;
    return { '--from-x': `${x}px`, '--from-y': '-240px' };
  };
  /** Deal order: one card per player per round, starting after me. */
  const dealDelay = (opponentIndex: number, cardIndex: number) => (cardIndex * n + opponentIndex) * DEAL_STEP_MS;

  const onCardClick = (card: Card) => {
    if (!myTurn || !playable.has(card.id)) return;
    if (card.kind === 'wild' || card.kind === 'wild4') return setColorPickFor(card.id);
    act({ type: 'play', cardId: card.id });
  };
  const onColor = (color: Color) => {
    if (colorPickFor) {
      act({ type: 'play', cardId: colorPickFor, chosenColor: color });
      setColorPickFor(null);
    } else {
      act({ type: 'chooseColor', color });
    }
  };

  const showHandFaces = !overlay;
  const handCards: { key: string; card: Card | null }[] = showHandFaces
    ? hand.map((c) => ({ key: c.id, card: c }))
    : Array.from({ length: me?.cardCount ?? 0 }, (_, i) => ({ key: `back-${i}`, card: null }));

  return (
    <div className={`demo fs-root${overlay ? ' overlay-mode' : ''}`}>
      {overlay ? (
        toolbar && <div className="demo-toolbar">{toolbar}</div>
      ) : (
        <div className="demo-toolbar">
          {toolbar}
          <FullscreenButton m={m} />
        </div>
      )}
      {askNotify && (
        <button
          type="button"
          className="btn btn-small notify-ask"
          onClick={async () => {
            await enableNotifications();
            setAskNotify(false);
          }}
        >
          🔔 {m.game.notifyEnable}
        </button>
      )}
      <div className="table-wrap">
        <div className="table">
          <div className={`opponents${opponents.length > 4 ? ' many' : ''}`}>
            {opponents.map((p, k) => (
              <div key={p.id} className={`opponent${t.currentPlayerId === p.id ? ' active' : ''}${p.online === false ? ' offline' : ''}`}>
                <Avatar src={p.image} name={p.name} size={opponents.length > 4 ? 30 : 40} />
                <div className="opponent-name">{p.name}</div>
                <div className="mini-hand" aria-label={format(m.game.cards, { n: p.cardCount })}>
                  {Array.from({ length: Math.min(p.cardCount, 10) }, (_, i) => (
                    <span
                      key={i}
                      className={dealing ? 'mini-card dealing' : 'mini-card'}
                      style={dealing ? { animationDelay: `${dealDelay(k, i)}ms` } : undefined}
                    >
                      <CardBack width={22} variant={cardBack} />
                    </span>
                  ))}
                </div>
                <div className="count">
                  {format(m.game.cards, { n: p.cardCount })}
                  {p.online === false && ` · ${m.room.offline}`}
                </div>
                {p.cardCount === 1 && p.unoCalled && <div className="uno-badge">UNO</div>}
              </div>
            ))}
          </div>

          <div className="center">
            <button className="deck" onClick={() => canDraw && act({ type: 'draw' })} disabled={!canDraw} aria-label={m.game.draw}>
              <CardBack width={86} variant={cardBack} />
              <span className="deck-count">{t.drawPileCount}</span>
            </button>
            <div className="discard" style={{ '--table-color': COLOR_HEX[t.currentColor] } as CSSProperties}>
              <div className={`discard-ring ${t.direction === 1 ? 'cw' : 'ccw'}`} aria-hidden="true" />
              {t.discardTop.map((c) => (
                <div
                  key={c.id}
                  className={`pile-card${c.id === top.id ? ' top' : ''}${playedBy.has(c.id) ? ' flown' : ''}`}
                  style={{ ...pileStyle(c.id), ...flyFrom(playedBy.get(c.id)) } as CSSProperties}
                >
                  <UnoCard card={c} width={96} title={c.id === top.id ? cardName(c, m) : undefined} />
                </div>
              ))}
            </div>
            <div className="info">
              <div className="color-dot" style={{ background: COLOR_HEX[t.currentColor] }} title={m.game.activeColor} />
              <div className={`direction ${t.direction === 1 ? 'cw' : 'ccw'}`} title={m.game.direction}>
                {t.direction === 1 ? '↻' : '↺'}
              </div>
              <div className="small">{t.direction === 1 ? m.game.clockwise : m.game.counterClockwise}</div>
            </div>
          </div>

          <div className="status">
            {t.phase === 'finished' ? null : t.currentPlayerId === meId && !overlay ? (
              <strong>
                {m.game.yourTurn}
                {timeLeft !== null && ` · ${format(m.game.timer, { s: timeLeft })}`}
              </strong>
            ) : (
              <span>
                {format(m.game.turnOf, { name: nameOf(t.currentPlayerId) })}
                {timeLeft !== null && ` · ${format(m.game.timer, { s: timeLeft })}`}
              </span>
            )}
          </div>

          {!overlay && (
            <div className="actions">
              <button className="btn" disabled={!canDraw} onClick={() => act({ type: 'draw' })}>
                {m.game.draw}
              </button>
              {canKeep && (
                <button className="btn" onClick={() => act({ type: 'pass' })}>
                  {m.game.keep}
                </button>
              )}
              <button className="btn btn-uno" disabled={!canCallUno} onClick={() => act({ type: 'callUno' })}>
                {m.game.uno}
              </button>
              {catchable && (
                <button className="btn btn-catch" onClick={() => act({ type: 'catchUno', targetId: catchable })}>
                  {format(m.game.catchUno, { name: nameOf(catchable) })}
                </button>
              )}
            </div>
          )}

          <div className={`hand${myTurn ? ' my-turn' : ''}${streamerMode ? ' streamer' : ''}`}>
            {overlay && me && <div className="overlay-me">{me.name}</div>}
            {handCards.map(({ key, card }, i) => {
              if (!card) {
                return (
                  <span key={key} className="hand-card">
                    <CardBack width={70} variant={cardBack} />
                  </span>
                );
              }
              const ok = myTurn && playable.has(card.id);
              const fresh = !dealing && now - (seenAt.current.get(card.id) ?? 0) < NEW_CARD_MS;
              return (
                <button
                  key={key}
                  style={dealing ? { animationDelay: `${dealDelay(n - 1, i)}ms` } : undefined}
                  className={`hand-card${ok ? ' playable' : ''}${card.id === t.drawnCardId ? ' drawn' : ''}${dealing ? ' dealing' : ''}${fresh ? ' fresh' : ''}`}
                  onClick={() => onCardClick(card)}
                  disabled={!ok}
                  aria-label={cardName(card, m)}
                >
                  <span className="face">
                    <UnoCard card={card} width={84} />
                  </span>
                  {streamerMode && (
                    <span className="back">
                      <CardBack width={84} variant={cardBack} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {me && me.unoCalled && me.cardCount === 1 && <div className="uno-badge me">UNO</div>}
        </div>

        {!overlay && (
          <aside className="log">
            <h2>{m.game.log}</h2>
            <ol>
              {log.map((l) => (
                <li key={l.id}>{l.text}</li>
              ))}
            </ol>
          </aside>
        )}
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
            <h2>{format(m.game.draw4Title, { name: nameOf(t.draw4PlayerId ?? '') })}</h2>
            <p className="small">{m.game.challengeHint}</p>
            <div className="modal-actions">
              <button className="btn btn-primary" onClick={() => act({ type: 'acceptDraw4' })}>
                {m.game.accept}
              </button>
              <button className="btn" onClick={() => act({ type: 'challengeDraw4' })}>
                {m.game.challenge}
              </button>
            </div>
          </div>
        </div>
      )}

      {t.winnerId && !overlay && hiddenResult === resultKey && (
        <div className="result-bar">
          <button className="btn btn-small" onClick={() => setHiddenResult(null)}>
            {m.game.showResult}
          </button>
          {resultActions}
        </div>
      )}
      {t.winnerId && !overlay && hiddenResult !== resultKey && (
        <div className="modal" role="dialog">
          <div className="modal-box result">
            <button type="button" className="modal-close" aria-label={m.game.close} onClick={() => setHiddenResult(resultKey)}>
              ×
            </button>
            <h2>{t.winnerId === meId ? m.game.youWon : format(m.game.winner, { name: nameOf(t.winnerId) })}</h2>
            <p>{format(m.game.points, { points: t.winnerPoints })}</p>
            <table>
              <thead>
                <tr>
                  <th />
                  <th />
                  <th>{m.game.cardsLeft}</th>
                </tr>
              </thead>
              <tbody>
                {t.seats.map((p) => (
                  <tr key={p.id} className={p.id === t.winnerId ? 'win' : undefined}>
                    <td>
                      <Avatar src={p.image} name={p.name} size={26} />
                    </td>
                    <td>{p.name}</td>
                    <td>{finalCounts?.[p.id] ?? p.cardCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="modal-actions">{resultActions}</div>
          </div>
        </div>
      )}
      {t.winnerId && overlay && (
        <div className="overlay-winner">{format(m.game.winner, { name: nameOf(t.winnerId) })}</div>
      )}
    </div>
  );
}
