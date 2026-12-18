'use server';

import { randomBytes } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { and, eq, ne, sql } from 'drizzle-orm';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { isCardBack } from '@/components/UnoCard';
import { normalizeNickname, validateNickname } from '@/lib/nickname';
import { hasBannedWord } from '@/lib/server/chatFilter';
import { getAuth } from '@/lib/server/auth';
import { db, dbReady, schema } from '@/lib/server/db';
import { dataPath } from '@/lib/server/env';

export type ActionState = { ok: boolean; error?: string } | null;

async function currentUserId(): Promise<string | null> {
  await dbReady();
  const session = await (await getAuth()).api.getSession({ headers: await headers() });
  return session?.user.id ?? null;
}

export async function updateProfile(_prev: ActionState, form: FormData): Promise<ActionState> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: 'generic' };
  const nickname = normalizeNickname(String(form.get('nickname') ?? ''));
  const problem = validateNickname(nickname);
  if (problem) return { ok: false, error: problem };
  if (await hasBannedWord(nickname)) return { ok: false, error: 'NICKNAME_BAD' };
  const taken = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(sql`lower(${schema.users.nickname}) = lower(${nickname})`, ne(schema.users.id, userId)))
    .limit(1);
  if (taken.length) return { ok: false, error: 'NICKNAME_TAKEN' };
  await db
    .update(schema.users)
    .set({
      nickname,
      name: nickname,
      soundEnabled: form.get('soundEnabled') === 'on',
      notificationsEnabled: form.get('notificationsEnabled') === 'on',
      streamerMode: form.get('streamerMode') === 'on',
      ...(isCardBack(form.get('cardBack')) && { cardBack: String(form.get('cardBack')) }),
      updatedAt: new Date(),
    })
    .where(eq(schema.users.id, userId));
  revalidatePath('/', 'layout');
  return { ok: true };
}

const MAX_AVATAR_BYTES = 1024 * 1024;

/** Detects the image type from the file's first bytes; the name and MIME type can lie. */
function imageType(bytes: Uint8Array): 'png' | 'jpg' | 'webp' | null {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  const riff = String.fromCharCode(...bytes.slice(0, 4));
  const webp = String.fromCharCode(...bytes.slice(8, 12));
  if (riff === 'RIFF' && webp === 'WEBP') return 'webp';
  return null;
}

async function removeOldAvatar(image: string | null | undefined) {
  const match = image?.match(/^\/api\/avatars\/([\w-]+\.(?:png|jpg|webp))$/);
  if (match) await unlink(dataPath('avatars', match[1]!)).catch(() => undefined);
}

export async function uploadAvatar(_prev: ActionState, form: FormData): Promise<ActionState> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: 'generic' };
  const file = form.get('avatar');
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: 'AVATAR_TYPE' };
  if (file.size > MAX_AVATAR_BYTES) return { ok: false, error: 'AVATAR_SIZE' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = imageType(bytes);
  if (!type) return { ok: false, error: 'AVATAR_TYPE' };
  const name = `${userId.replace(/[^\w-]/g, '')}-${randomBytes(6).toString('hex')}.${type}`;
  await writeFile(path.join(dataPath('avatars', name)), bytes);
  const [user] = await db.select({ image: schema.users.image }).from(schema.users).where(eq(schema.users.id, userId));
  await db.update(schema.users).set({ image: `/api/avatars/${name}`, updatedAt: new Date() }).where(eq(schema.users.id, userId));
  await removeOldAvatar(user?.image);
  revalidatePath('/', 'layout');
  return { ok: true };
}

export async function removeAvatar(): Promise<void> {
  const userId = await currentUserId();
  if (!userId) return;
  const [user] = await db.select({ image: schema.users.image }).from(schema.users).where(eq(schema.users.id, userId));
  await db.update(schema.users).set({ image: null, updatedAt: new Date() }).where(eq(schema.users.id, userId));
  await removeOldAvatar(user?.image);
  revalidatePath('/', 'layout');
}

/** Creates (or replaces) the secret OBS overlay token. */
export async function regenerateOverlayToken(): Promise<void> {
  const userId = await currentUserId();
  if (!userId) return;
  await db
    .update(schema.users)
    .set({ overlayToken: randomBytes(24).toString('base64url'), updatedAt: new Date() })
    .where(eq(schema.users.id, userId));
  revalidatePath('/', 'layout');
}

/** Detaches a sign-in method; the last one can never be removed. */
export async function unlinkProvider(_prev: ActionState, form: FormData): Promise<ActionState> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: 'generic' };
  const accountId = String(form.get('accountId') ?? '');
  try {
    await (await getAuth()).api.unlinkAccount({ body: { accountId }, headers: await headers() });
  } catch (e) {
    return { ok: false, error: authErrorCode(e) };
  }
  revalidatePath('/', 'layout');
  return { ok: true };
}

/** Adds email + password sign-in to an account made with Google or Twitch. */
export async function addPassword(_prev: ActionState, form: FormData): Promise<ActionState> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: 'generic' };
  const password = String(form.get('password') ?? '');
  if (password !== String(form.get('confirm') ?? '')) return { ok: false, error: 'PASSWORDS_DIFFER' };
  if (password.length < 8) return { ok: false, error: 'PASSWORD_TOO_SHORT' };
  try {
    await (await getAuth()).api.setPassword({ body: { newPassword: password }, headers: await headers() });
  } catch (e) {
    return { ok: false, error: authErrorCode(e) };
  }
  revalidatePath('/', 'layout');
  return { ok: true };
}

function authErrorCode(e: unknown): string {
  const code = (e as { body?: { code?: string } })?.body?.code;
  return typeof code === 'string' ? code : 'generic';
}
