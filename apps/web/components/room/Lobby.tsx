'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';
import { getSocket } from '@/lib/realtime/client';
import type { RoomSnapshot } from '@/lib/realtime/protocol';
import type { Locale, Messages } from '@/lib/i18n';
import { Avatar } from '../Avatar';

export function Lobby({
  locale,
  m,
  room,
  meId,
  twitch = null,
  onError,
}: {
  locale: Locale;
  m: Messages;
  room: RoomSnapshot;
  meId: string;
  twitch?: 'ready' | 'needScope' | null;
  onError: (error: string) => void;
}) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [twitchState, setTwitchState] = useState(twitch);
  const [twitchBusy, setTwitchBusy] = useState(false);
  const [twitchSent, setTwitchSent] = useState(false);

  const shareTwitch = () => {
    setTwitchBusy(true);
    getSocket().emit('room:twitchInvite', locale, (res) => {
      setTwitchBusy(false);
      if (res.ok) {
        setTwitchSent(true);
        setTimeout(() => setTwitchSent(false), 3000);
        return;
      }
      if (res.error === 'TWITCH_SCOPE') setTwitchState('needScope');
      onError(res.error);
    });
  };
  const allowTwitch = () =>
    authClient.linkSocial({
      provider: 'twitch',
      scopes: ['user:write:chat'],
      callbackURL: `/${locale}/room/${room.code}`,
      errorCallbackURL: `/${locale}/room/${room.code}`,
    });
  const r = m.room;
  const isOwner = room.ownerId === meId;
  const me = room.players.find((p) => p.id === meId);
  const others = room.players.filter((p) => p.id !== room.ownerId);
  const canStart = isOwner && room.players.length >= room.minPlayers && others.every((p) => p.ready);
  const link = typeof window !== 'undefined' ? `${window.location.origin}/${locale}/room/${room.code}` : '';

  const copy = async () => {
    await navigator.clipboard.writeText(link).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="lobby">
      <header className="lobby-head">
        <div>
          <h1>{room.name}</h1>
          <p className="muted">
            {room.isPublic ? r.public : r.private} · {room.players.length}/{room.maxPlayers}
          </p>
        </div>
        <div className="room-code">
          <span className="muted small">{r.code}</span>
          <strong>{room.code}</strong>
        </div>
      </header>

      <div className="panel invite">
        <span className="small muted">{r.inviteLink}</span>
        <div className="row">
          <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
          <button className="btn btn-small" onClick={copy}>
            {copied ? r.copied : r.copy}
          </button>
        </div>
        {twitchState && (
          <div className="twitch-share">
            {twitchState === 'ready' ? (
              <button type="button" className="btn btn-small btn-twitch" onClick={shareTwitch} disabled={twitchBusy}>
                {twitchSent ? r.twitchSent : r.twitchShare}
              </button>
            ) : (
              <>
                <button type="button" className="btn btn-small btn-twitch" onClick={allowTwitch}>
                  {r.twitchAllow}
                </button>
                <span className="hint">{r.twitchAllowHint}</span>
              </>
            )}
          </div>
        )}
      </div>

      <ul className="lobby-players">
        {room.players.map((p) => (
          <li key={p.id} className={p.online ? undefined : 'offline'}>
            <Avatar src={p.image} name={p.nickname} size={40} />
            <span className="lobby-name">
              {p.nickname}
              {p.id === meId && <span className="muted"> ({r.you})</span>}
              {p.id === room.ownerId && <span className="tag">{r.owner}</span>}
              {!p.online && <span className="muted small"> · {r.offline}</span>}
            </span>
            {p.id !== room.ownerId && <span className={`ready-tag${p.ready ? ' on' : ''}`}>{p.ready ? r.ready : r.notReady}</span>}
            {isOwner && p.id !== meId && (
              <button className="link-button small" onClick={() => getSocket().emit('room:kick', p.id)}>
                {r.kick}
              </button>
            )}
          </li>
        ))}
        {Array.from({ length: room.maxPlayers - room.players.length }, (_, i) => (
          <li key={`empty-${i}`} className="empty">
            <span className="user-avatar letter empty-seat" style={{ width: 40, height: 40 }} />
            <span className="muted">…</span>
          </li>
        ))}
      </ul>

      <p className="muted small">{isOwner ? r.lobbyHint : r.waitingOwner}</p>
      {hint && <p className="form-error">{hint}</p>}

      <div className="row">
        {isOwner ? (
          <button
            className="btn btn-primary"
            disabled={!canStart}
            onClick={() =>
              getSocket().emit('room:start', (res) => {
                if (!res.ok) setHint((m.room.errors as Record<string, string>)[res.error] ?? m.room.errors.generic);
              })
            }
          >
            {r.start}
          </button>
        ) : (
          <button className={`btn ${me?.ready ? '' : 'btn-primary'}`} onClick={() => getSocket().emit('room:ready', !me?.ready)}>
            {me?.ready ? r.cancelReady : r.imReady}
          </button>
        )}
        <button
          className="btn"
          onClick={() =>
            getSocket().emit('room:leave', (res) => {
              if (!res.ok) return onError(res.error);
              router.push(`/${locale}`);
            })
          }
        >
          {r.leave}
        </button>
      </div>
    </div>
  );
}
