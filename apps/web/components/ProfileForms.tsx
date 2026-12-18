'use client';

import { useActionState } from 'react';
import { removeAvatar, updateProfile, uploadAvatar, type ActionState } from '@/app/[locale]/profile/actions';
import { authErrorText } from '@/lib/authErrors';
import type { Messages } from '@/lib/i18n';
import { NICKNAME_MAX, NICKNAME_MIN } from '@/lib/nickname';
import { Avatar } from './Avatar';
import { CARD_BACKS, CardBack } from './UnoCard';

type Props = {
  m: Messages;
  user: {
    nickname: string;
    image: string | null;
    soundEnabled: boolean;
    notificationsEnabled: boolean;
    streamerMode: boolean;
    cardBack: string;
  };
};

function errorText(state: ActionState, m: Messages): string | null {
  if (!state || state.ok || !state.error) return null;
  const own = m.profile.errors as Record<string, string>;
  return own[state.error] ?? authErrorText({ code: state.error }, m.auth.errors);
}

export function ProfileForms({ m, user }: Props) {
  const [profileState, profileAction, profilePending] = useActionState(updateProfile, null);
  const [avatarState, avatarAction, avatarPending] = useActionState(uploadAvatar, null);
  const p = m.profile;

  return (
    <div className="profile-forms">
      <section className="panel">
        <h2>{p.avatar}</h2>
        <div className="avatar-row">
          <Avatar src={user.image} name={user.nickname} size={72} />
          <form action={avatarAction} className="avatar-form">
            <input type="file" name="avatar" accept="image/png,image/jpeg,image/webp" required />
            <button className="btn btn-small" disabled={avatarPending}>
              {p.uploadAvatar}
            </button>
          </form>
          {user.image && (
            <form action={removeAvatar}>
              <button className="btn btn-small">{p.removeAvatar}</button>
            </form>
          )}
        </div>
        <p className="hint">{p.avatarHint}</p>
        {errorText(avatarState, m) && <p className="form-error">{errorText(avatarState, m)}</p>}
      </section>

      <section className="panel">
        <h2>{p.settings}</h2>
        <form action={profileAction} className="form">
          <label>
            {m.auth.nickname}
            <input name="nickname" defaultValue={user.nickname} required minLength={NICKNAME_MIN} maxLength={NICKNAME_MAX} />
            <span className="hint">{m.auth.nicknameHint}</span>
          </label>
          <label className="check">
            <input type="checkbox" name="soundEnabled" defaultChecked={user.soundEnabled} /> {p.sound}
          </label>
          <label className="check">
            <input type="checkbox" name="notificationsEnabled" defaultChecked={user.notificationsEnabled} /> {p.notifications}
          </label>
          <label className="check">
            <input type="checkbox" name="streamerMode" defaultChecked={user.streamerMode} /> {p.streamerMode}
          </label>
          <span className="hint">{p.streamerModeHint}</span>
          <fieldset className="card-backs">
            <legend>{p.cardBack}</legend>
            {CARD_BACKS.map((b) => (
              <label key={b} className="card-back-option">
                <input type="radio" name="cardBack" value={b} defaultChecked={user.cardBack === b} />
                <CardBack width={64} variant={b} />
                <span>{(p.cardBacks as Record<string, string>)[b]}</span>
              </label>
            ))}
          </fieldset>
          {errorText(profileState, m) && <p className="form-error">{errorText(profileState, m)}</p>}
          {profileState?.ok && <p className="notice">{p.saved}</p>}
          <button className="btn btn-primary" disabled={profilePending}>
            {p.save}
          </button>
        </form>
      </section>
    </div>
  );
}
