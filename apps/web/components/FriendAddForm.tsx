'use client';

import { useActionState } from 'react';
import { addFriendByNickname } from '@/app/[locale]/friends/actions';
import type { Messages } from '@/lib/i18n';

export function FriendAddForm({ m }: { m: Messages }) {
  const [state, action, pending] = useActionState(addFriendByNickname, null);
  const f = m.friends;
  const err = state && !state.ok ? ((f.errors as Record<string, string>)[state.error ?? ''] ?? f.errors.generic) : null;
  return (
    <form action={action} className="friend-add">
      <input name="nickname" placeholder={f.addPlaceholder} required maxLength={40} autoComplete="off" />
      <button className="btn btn-small btn-primary" disabled={pending}>
        {f.add}
      </button>
      {err && <p className="form-error">{err}</p>}
    </form>
  );
}
