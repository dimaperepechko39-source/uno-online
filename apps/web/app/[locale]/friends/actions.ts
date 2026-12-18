'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { getAuth } from '@/lib/server/auth';
import { dbReady } from '@/lib/server/db';
import { acceptFriend, findByNickname, removeFriend, requestFriend } from '@/lib/server/friends';

export type FriendActionState = { ok: boolean; error?: string } | null;

async function me(): Promise<string | null> {
  await dbReady();
  const session = await (await getAuth()).api.getSession({ headers: await headers() });
  return session?.user.id ?? null;
}

export async function addFriendByNickname(_prev: FriendActionState, form: FormData): Promise<FriendActionState> {
  const userId = await me();
  if (!userId) return { ok: false, error: 'generic' };
  const other = await findByNickname(String(form.get('nickname') ?? '').slice(0, 40));
  if (!other) return { ok: false, error: 'NOT_FOUND' };
  const error = await requestFriend(userId, other.id);
  revalidatePath('/', 'layout');
  return error ? { ok: false, error } : { ok: true };
}

export async function addFriend(form: FormData): Promise<void> {
  const userId = await me();
  if (!userId) return;
  await requestFriend(userId, String(form.get('id') ?? ''));
  revalidatePath('/', 'layout');
}

export async function acceptFriendAction(form: FormData): Promise<void> {
  const userId = await me();
  if (!userId) return;
  await acceptFriend(userId, String(form.get('id') ?? ''));
  revalidatePath('/', 'layout');
}

export async function removeFriendAction(form: FormData): Promise<void> {
  const userId = await me();
  if (!userId) return;
  await removeFriend(userId, String(form.get('id') ?? ''));
  revalidatePath('/', 'layout');
}
