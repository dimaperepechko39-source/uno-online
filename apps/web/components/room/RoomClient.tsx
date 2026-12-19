'use client';

import type { CardBackStyle } from '../UnoCard';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameEvent } from '@uno/engine';
import { getSocket } from '@/lib/realtime/client';
import type { ClientAction, GameSnapshot, RoomSnapshot } from '@/lib/realtime/protocol';
import { type Locale, type Messages } from '@/lib/i18n';
import { GameTable, useCountdown, useDealing, useEventLog, type TableState } from '../game/GameTable';
import { Lobby } from './Lobby';

export function roomErrorText(error: string | undefined, m: Messages): string {
  const t = m.room.errors as Record<string, string>;
  return (error && t[error]) || t.generic!;
}

function toTable(g: GameSnapshot, room: RoomSnapshot | null): TableState {
  const v = g.view;
  const online = new Map(room?.players.map((p) => [p.id, p.online]) ?? []);
  return {
    seats: v.players.map((p) => {
      const info = g.players.find((x) => x.id === p.id);
      return {
        id: p.id,
        name: info?.nickname ?? '?',
        image: info?.image ?? null,
        cardCount: p.cardCount,
        unoCalled: p.unoCalled,
        online: online.get(p.id) ?? false,
      };
    }),
    hand: v.hand,
    playableCardIds: v.playableCardIds,
    discardTop: v.discardTop,
    currentColor: v.currentColor,
    direction: v.direction,
    currentPlayerId: v.currentPlayerId,
    phase: v.phase,
    drawnCardId: v.drawnCardId,
    draw4PlayerId: v.draw4PlayerId,
    unoVulnerableId: v.unoVulnerableId,
    winnerId: v.winnerId,
    winnerPoints: v.winnerPoints,
    drawPileCount: v.drawPileCount,
  };
}

export function RoomClient({
  locale,
  code,
  meId,
  streamerMode,
  m,
  feedback,
  twitch = null,
  cardBack = 'classic',
}: {
  cardBack?: CardBackStyle;
  m: Messages;
  twitch?: 'ready' | 'needScope' | null;
  feedback: { sound: boolean; notify: boolean };
  locale: Locale;
  code: string;
  meId: string;
  streamerMode: boolean;
}) {
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [game, setGame] = useState<GameSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [dismissedGame, setDismissedGame] = useState<string | null>(null);
  const [clockOffset, setClockOffset] = useState(0);
  const gameRef = useRef<GameSnapshot | null>(null);
  const names = useRef(new Map<string, string>());
  const events = useEventLog(m, (id) => names.current.get(id) ?? '?');
  const pushEvents = events.push;

  useEffect(() => {
    const socket = getSocket();
    const join = () => {
      setConnected(true);
      socket.emit('room:join', code, (r) => {
        if (!r.ok) setError(roomErrorText(r.error, m));
      });
    };
    const onRoom = (r: RoomSnapshot) => {
      for (const p of r.players) names.current.set(p.id, p.nickname);
      setRoom(r);
    };
    const onGame = (g: GameSnapshot | null) => {
      if (g) {
        for (const p of g.players) names.current.set(p.id, p.nickname);
        setClockOffset(g.serverNow - Date.now());
      }
      gameRef.current = g;
      setGame(g);
    };
    const onEvents = (e: GameEvent[]) => pushEvents(e);
    const onKicked = () => setError(m.room.kicked);
    const onDisconnect = () => setConnected(false);
    // Only a refused login is final; network errors just mean "keep reconnecting".
    const onConnectError = (e: Error) => {
      setConnected(false);
      if (e.message === 'UNAUTHORIZED') setError(roomErrorText(e.message, m));
    };

    socket.on('connect', join);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('room:state', onRoom);
    socket.on('game:state', onGame);
    socket.on('game:events', onEvents);
    socket.on('room:kicked', onKicked);
    if (socket.connected) join();
    else socket.connect();
    return () => {
      socket.off('connect', join);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('room:state', onRoom);
      socket.off('game:state', onGame);
      socket.off('game:events', onEvents);
      socket.off('room:kicked', onKicked);
    };
  }, [code, m, pushEvents]);

  const onAction = useCallback((action: ClientAction) => {
    const g = gameRef.current;
    if (!g) return;
    getSocket().emit('game:action', { action, seq: g.view.seq }, (r) => {
      if (!r.ok) console.warn('Move rejected', r.error);
    });
  }, []);

  const view = game?.view;
  const totalCards = (view?.players.length ?? 0) * 7;
  const dealing = useDealing(view && view.seq === 0 ? game!.gameId : null, totalCards);
  const timeLeft = useCountdown(view && view.phase !== 'finished' ? game!.deadline : null, clockOffset);
  const table = useMemo(() => (game ? toTable(game, room) : null), [game, room]);

  if (error) {
    return (
      <div className="auth-box">
        <p className="form-error">{error}</p>
        <Link href={`/${locale}`} className="btn">
          {m.nav.home}
        </Link>
      </div>
    );
  }
  if (!room) return <div className="auth-box muted">{m.room.connecting}</div>;

  const showGame = game && table && (room.status === 'playing' || dismissedGame !== game.gameId);
  const banner = !connected && <div className="banner">{m.room.reconnecting}</div>;

  if (showGame) {
    const backToRoom = () => setDismissedGame(game.gameId);
    const playAgain = () => {
      setDismissedGame(game.gameId);
      if (room.ownerId !== meId) getSocket().emit('room:ready', true);
    };
    return (
      <>
        {banner}
        <GameTable
          feedback={feedback}
          m={m}
          meId={meId}
          table={table}
          log={events.log}
          playedBy={events.playedBy}
          dealing={dealing}
          timeLeft={timeLeft}
          streamerMode={streamerMode}
          cardBack={cardBack}
          onAction={onAction}
          toolbar={
            <span className="muted small">
              {room.name} · {m.room.code}: <strong>{room.code}</strong>
            </span>
          }
          resultActions={
            <>
              <button className="btn btn-primary" onClick={playAgain}>
                {m.room.playAgain}
              </button>
              <button className="btn" onClick={backToRoom}>
                {m.room.backToRoom}
              </button>
            </>
          }
        />
      </>
    );
  }

  return (
    <>
      {banner}
      <Lobby locale={locale} m={m} room={room} meId={meId} twitch={twitch} onError={(e) => setError(roomErrorText(e, m))} />
    </>
  );
}
