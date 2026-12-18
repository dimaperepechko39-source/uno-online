import Link from 'next/link';
import { acceptFriendAction, removeFriendAction } from '@/app/[locale]/friends/actions';
import type { Messages } from '@/lib/i18n';
import type { FriendEntry, FriendsView } from '@/lib/server/friends';
import { Avatar } from './Avatar';
import { FriendAddForm } from './FriendAddForm';

function Row({ e, locale, m, children }: { e: FriendEntry; locale: string; m: Messages; children?: React.ReactNode }) {
  const f = m.friends;
  const status = e.playing ? f.playing : e.roomCode ? f.inRoom : e.online ? f.online : f.offline;
  return (
    <li className={e.online ? 'on' : undefined}>
      <span className={`presence${e.online ? ' on' : ''}`} aria-hidden="true" />
      <Avatar src={e.image} name={e.nickname} size={32} />
      <Link href={`/${locale}/player/${encodeURIComponent(e.nickname)}`} className="friend-name">
        {e.nickname}
      </Link>
      <span className="muted small">
        {status} · {e.rating}
      </span>
      <span className="friend-actions">{children}</span>
    </li>
  );
}

function Btn({ action, id, label, primary }: { action: (f: FormData) => Promise<void>; id: string; label: string; primary?: boolean }) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <button className={`btn btn-small${primary ? ' btn-primary' : ''}`}>{label}</button>
    </form>
  );
}

export function FriendsPanel({ view, m, locale }: { view: FriendsView; m: Messages; locale: string }) {
  const f = m.friends;
  return (
    <section className="panel friends">
      <h2>{f.title}</h2>
      <FriendAddForm m={m} />
      {view.incoming.length > 0 && (
        <>
          <h3>{f.incoming}</h3>
          <ul className="friend-list">
            {view.incoming.map((e) => (
              <Row key={e.id} e={e} locale={locale} m={m}>
                <Btn action={acceptFriendAction} id={e.id} label={f.accept} primary />
                <Btn action={removeFriendAction} id={e.id} label={f.decline} />
              </Row>
            ))}
          </ul>
        </>
      )}
      {view.friends.length ? (
        <ul className="friend-list">
          {view.friends.map((e) => (
            <Row key={e.id} e={e} locale={locale} m={m}>
              {e.roomCode && !e.playing && (
                <Link href={`/${locale}/room/${e.roomCode}`} className="btn btn-small btn-primary">
                  {f.join}
                </Link>
              )}
              <Btn action={removeFriendAction} id={e.id} label={f.remove} />
            </Row>
          ))}
        </ul>
      ) : (
        <p className="muted">{f.empty}</p>
      )}
      {view.outgoing.length > 0 && (
        <>
          <h3>{f.outgoing}</h3>
          <ul className="friend-list">
            {view.outgoing.map((e) => (
              <Row key={e.id} e={e} locale={locale} m={m}>
                <Btn action={removeFriendAction} id={e.id} label={f.cancel} />
              </Row>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
