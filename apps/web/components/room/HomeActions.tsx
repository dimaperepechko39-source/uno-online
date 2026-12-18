'use client';

import { track } from '@/components/Analytics';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { getSocket } from '@/lib/realtime/client';
import { format, type Locale, type Messages } from '@/lib/i18n';
import { roomErrorText } from './RoomClient';

export interface RoomLimits {
  minPlayers: number;
  maxPlayers: number;
  allowPublic: boolean;
  allowPrivate: boolean;
}

export function CreateRoomForm({ locale, m, nickname, limits }: { locale: Locale; m: Messages; nickname: string; limits: RoomLimits }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const r = m.room;

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const socket = getSocket();
    if (!socket.connected) socket.connect();
    socket.emit(
      'room:create',
      {
        name: String(form.get('name') || format(r.defaultName, { name: nickname })),
        maxPlayers: Number(form.get('maxPlayers')),
        isPublic: form.get('visibility') === 'public',
      },
      (res) => {
        if (!res.ok) {
          setBusy(false);
          return setError(roomErrorText(res.error, m));
        }
        track('create_room', { visibility: form.get('visibility') === 'public' ? 'public' : 'private' });
        router.push(`/${locale}/room/${res.code}`);
      },
    );
  };

  return (
    <form className="form panel" onSubmit={onSubmit}>
      <h2>{r.createTitle}</h2>
      <label>
        {r.name}
        <input name="name" maxLength={40} placeholder={format(r.defaultName, { name: nickname })} />
      </label>
      <label>
        {r.maxPlayers}
        <select name="maxPlayers" defaultValue={Math.min(limits.maxPlayers, Math.max(limits.minPlayers, 4))}>
          {Array.from({ length: limits.maxPlayers - limits.minPlayers + 1 }, (_, i) => i + limits.minPlayers).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="radio-row">
        <legend>{r.visibility}</legend>
        {limits.allowPrivate && (
          <label className="check">
            <input type="radio" name="visibility" value="private" defaultChecked /> {r.private}
          </label>
        )}
        {limits.allowPublic && (
          <label className="check">
            <input type="radio" name="visibility" value="public" defaultChecked={!limits.allowPrivate} /> {r.public}
          </label>
        )}
      </fieldset>
      {error && <p className="form-error">{error}</p>}
      <button className="btn btn-primary" disabled={busy}>
        {r.create}
      </button>
    </form>
  );
}

export function JoinRoomForm({ locale, m }: { locale: Locale; m: Messages }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  return (
    <form
      className="form panel"
      onSubmit={(e) => {
        e.preventDefault();
        const clean = code.trim().toUpperCase();
        if (clean) router.push(`/${locale}/room/${encodeURIComponent(clean)}`);
      }}
    >
      <h2>{m.room.joinTitle}</h2>
      <div className="row">
        <input
          className="code-input"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          maxLength={12}
          placeholder={m.room.codePlaceholder}
          aria-label={m.room.codePlaceholder}
          required
        />
        <button className="btn btn-primary">{m.room.join}</button>
      </div>
    </form>
  );
}

/** Re-renders the server-side room list every few seconds. */
export function AutoRefresh({ seconds = 8 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}
