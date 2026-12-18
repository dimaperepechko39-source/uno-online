'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameEvent } from '@uno/engine';
import { overlaySocket } from '@/lib/realtime/client';
import type { GameSnapshot } from '@/lib/realtime/protocol';
import { getMessages, type Locale } from '@/lib/i18n';
import { GameTable, useCountdown, useDealing, useEventLog, type TableState } from '../game/GameTable';

/** What OBS shows: the streamer's table without their cards. */
export function OverlayClient({ token, locale }: { token: string; locale: Locale }) {
  const m = getMessages(locale);
  const [game, setGame] = useState<GameSnapshot | null>(null);
  const [offset, setOffset] = useState(0);
  const [denied, setDenied] = useState(false);
  const names = useRef(new Map<string, string>());
  const events = useEventLog(m, (id) => names.current.get(id) ?? '?');
  const pushEvents = events.push;

  useEffect(() => {
    const socket = overlaySocket(token);
    socket.on('overlay:state', (g: GameSnapshot | null) => {
      if (g) {
        for (const p of g.players) names.current.set(p.id, p.nickname);
        setOffset(g.serverNow - Date.now());
      }
      setGame(g);
    });
    socket.on('game:events', (e: GameEvent[]) => pushEvents(e));
    socket.on('connect_error', () => setDenied(true));
    socket.on('connect', () => setDenied(false));
    return () => {
      socket.disconnect();
    };
  }, [token, pushEvents]);

  const view = game?.view;
  const dealing = useDealing(view && view.seq === 0 ? game!.gameId : null, (view?.players.length ?? 0) * 7);
  const timeLeft = useCountdown(view && view.phase !== 'finished' ? game!.deadline : null, offset);
  const table = useMemo<TableState | null>(() => {
    if (!game) return null;
    const v = game.view;
    return {
      seats: v.players.map((p) => {
        const info = game.players.find((x) => x.id === p.id);
        return { id: p.id, name: info?.nickname ?? '?', image: info?.image ?? null, cardCount: p.cardCount, unoCalled: p.unoCalled };
      }),
      hand: [],
      playableCardIds: [],
      discardTop: v.discardTop,
      currentColor: v.currentColor,
      direction: v.direction,
      currentPlayerId: v.currentPlayerId,
      phase: v.phase,
      drawnCardId: null,
      draw4PlayerId: v.draw4PlayerId,
      unoVulnerableId: v.unoVulnerableId,
      winnerId: v.winnerId,
      winnerPoints: v.winnerPoints,
      drawPileCount: v.drawPileCount,
    };
  }, [game]);

  if (denied) return <div className="overlay-wait">✕</div>;
  if (!game || !table) return <div className="overlay-wait">{m.overlay.waiting}</div>;
  return (
    <GameTable
      m={m}
      meId={game.view.viewerId}
      table={table}
      log={events.log}
      playedBy={events.playedBy}
      dealing={dealing}
      timeLeft={timeLeft}
      overlay
    />
  );
}
