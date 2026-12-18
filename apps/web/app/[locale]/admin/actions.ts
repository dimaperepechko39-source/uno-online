'use server';

import { randomBytes } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { audit, getStaff, ROLES, type Role, type Staff } from '@/lib/server/admin';
import { db, schema } from '@/lib/server/db';
import { dataPath } from '@/lib/server/env';
import { roomManager } from '@/lib/server/rooms';
import { flattenMessages, getBuiltInMessages, isLocale, LOCALES } from '@/lib/i18n';
import { PUBLIC_PAGES } from '@/lib/seo';
import {
  getGameSettings,
  getSeoSettings,
  loadTranslations,
  saveSeoSettings,
  saveTranslations,
  type SeoEntry,
  getSystemSettings,
  saveGameSettings,
  saveSecrets,
  saveSystemSettings,
  SECRET_KEYS,
  type GameSettings,
  type SecretSettings,
  type SystemSettings,
} from '@/lib/server/settings';

import { parseWordList, type ChatFilterMode } from '@/lib/chatFilter';
import { getChatFilter, saveChatFilter } from '@/lib/server/chatFilter';

export type AdminResult = { ok: boolean; error?: string } | null;

async function staffOrThrow(adminOnly = false): Promise<Staff> {
  const staff = await getStaff();
  if (!staff || (adminOnly && staff.role !== 'admin')) throw new Error('FORBIDDEN');
  return staff;
}

function done() {
  revalidatePath('/', 'layout');
}

// ---------- users ----------

export async function setBanned(userId: string, banned: boolean): Promise<void> {
  const staff = await staffOrThrow();
  if (userId === staff.id) return;
  const [target] = await db.select({ role: schema.users.role }).from(schema.users).where(eq(schema.users.id, userId));
  if (!target) return;
  // Moderators can only block players.
  if (staff.role !== 'admin' && target.role !== 'user') return;
  await db.update(schema.users).set({ banned, updatedAt: new Date() }).where(eq(schema.users.id, userId));
  if (banned) {
    await db.delete(schema.userSessions).where(eq(schema.userSessions.userId, userId));
    roomManager()?.disconnectUser(userId);
  }
  await audit(staff, banned ? 'user.ban' : 'user.unban', { type: 'user', id: userId });
  done();
}

export async function setRole(userId: string, form: FormData): Promise<void> {
  const staff = await staffOrThrow(true);
  const role = String(form.get('role')) as Role;
  if (userId === staff.id || !ROLES.includes(role)) return;
  const [before] = await db.select({ role: schema.users.role }).from(schema.users).where(eq(schema.users.id, userId));
  if (!before) return;
  await db.update(schema.users).set({ role, updatedAt: new Date() }).where(eq(schema.users.id, userId));
  await audit(staff, 'user.role', { type: 'user', id: userId }, { from: before.role, to: role });
  done();
}

/**
 * Deletes an account the privacy-friendly way: personal data and sign-in methods are erased,
 * but the row stays (anonymous) so other players' match history remains correct.
 */
export async function deleteUser(userId: string): Promise<void> {
  const staff = await staffOrThrow(true);
  if (userId === staff.id) return;
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId));
  if (!user) return;
  const anon = `deleted_${randomBytes(3).toString('hex')}`;
  roomManager()?.disconnectUser(userId);
  await db.delete(schema.userSessions).where(eq(schema.userSessions.userId, userId));
  await db.delete(schema.authAccounts).where(eq(schema.authAccounts.userId, userId));
  await db.delete(schema.roomPlayers).where(eq(schema.roomPlayers.userId, userId));
  await db
    .update(schema.users)
    .set({
      name: anon,
      nickname: anon,
      email: `${anon}@deleted.invalid`,
      emailVerified: false,
      image: null,
      banned: true,
      role: 'user',
      overlayToken: null,
      updatedAt: new Date(),
    })
    .where(eq(schema.users.id, userId));
  const avatar = user.image?.match(/^\/api\/avatars\/([\w-]+\.(?:png|jpg|webp))$/);
  if (avatar) await unlink(dataPath('avatars', avatar[1]!)).catch(() => undefined);
  roomManager()?.forgetProfile(userId);
  await audit(staff, 'user.delete', { type: 'user', id: userId }, { nickname: user.nickname, email: user.email });
  done();
}

// ---------- rooms & games ----------

export async function endGame(code: string): Promise<void> {
  const staff = await staffOrThrow();
  const ok = await roomManager()?.adminEndGame(code);
  if (ok) await audit(staff, 'game.end', { type: 'room', id: code });
  done();
}

export async function deleteRoom(code: string): Promise<void> {
  const staff = await staffOrThrow();
  const ok = await roomManager()?.adminDeleteRoom(code);
  if (ok) await audit(staff, 'room.delete', { type: 'room', id: code });
  done();
}

// ---------- settings ----------

export async function saveGameSettingsAction(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  const staff = await staffOrThrow(true);
  const before = await getGameSettings();
  const num = (k: keyof GameSettings) => Number(form.get(k));
  const bool = (k: keyof GameSettings) => form.get(k) === 'on';
  const next = await saveGameSettings({
    ...before,
    minPlayers: num('minPlayers'),
    maxPlayers: num('maxPlayers'),
    initialHandSize: num('initialHandSize'),
    turnSeconds: num('turnSeconds'),
    unoPenalty: num('unoPenalty'),
    allowPublicRooms: bool('allowPublicRooms'),
    allowPrivateRooms: bool('allowPrivateRooms'),
    soundsEnabled: bool('soundsEnabled'),
    animationsEnabled: bool('animationsEnabled'),
    maintenance: bool('maintenance'),
  });
  const changed = Object.fromEntries(
    Object.entries(next).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k as keyof GameSettings])),
  );
  await audit(staff, 'settings.game', undefined, changed);
  done();
  return { ok: true };
}

export async function saveSystemSettingsAction(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  const staff = await staffOrThrow(true);
  const before = await getSystemSettings();
  const text = (k: string, max = 20000) => String(form.get(k) ?? '').slice(0, max);
  const next: SystemSettings = {
    ...before,
    projectName: text('projectName', 60).trim() || 'UNO Online',
    rulesText: { uk: text('rulesText.uk'), en: text('rulesText.en') },
    announcement: { uk: text('announcement.uk', 500), en: text('announcement.en', 500) },
    maintenanceMessage: { uk: text('maintenanceMessage.uk', 1000), en: text('maintenanceMessage.en', 1000) },
    emailSignupEnabled: form.get('emailSignupEnabled') === 'on',
    googleEnabled: form.get('googleEnabled') === 'on',
    twitchEnabled: form.get('twitchEnabled') === 'on',
  };
  await saveSystemSettings(next);
  const changed = Object.keys(next).filter(
    (k) => JSON.stringify(next[k as keyof SystemSettings]) !== JSON.stringify(before[k as keyof SystemSettings]),
  );
  await audit(staff, 'settings.system', undefined, { changed });
  done();
  return { ok: true };
}

export async function saveSecretsAction(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  const staff = await staffOrThrow(true);
  const changes: Partial<SecretSettings> = {};
  for (const k of SECRET_KEYS) changes[k] = String(form.get(k) ?? '');
  const changed = await saveSecrets(changes);
  // Only the names of changed keys go to the log, never the values.
  if (changed.length) await audit(staff, 'settings.secrets', undefined, { changed });
  done();
  return { ok: true };
}

const BRANDING_MAX = 512 * 1024;

function brandingType(bytes: Uint8Array): 'png' | 'jpg' | 'webp' | 'svg' | null {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpg';
  if (String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'webp';
  const head = new TextDecoder().decode(bytes.slice(0, 512)).trimStart().toLowerCase();
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) return 'svg';
  return null;
}

export async function uploadBranding(kind: 'logo' | 'favicon', _prev: AdminResult, form: FormData): Promise<AdminResult> {
  const staff = await staffOrThrow(true);
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0 || file.size > BRANDING_MAX) return { ok: false, error: 'size' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = brandingType(bytes);
  if (!type) return { ok: false, error: 'type' };
  const name = `${kind}-${randomBytes(6).toString('hex')}.${type}`;
  await writeFile(dataPath('branding', name), bytes);
  const before = await getSystemSettings();
  const key = kind === 'logo' ? 'logoUrl' : 'faviconUrl';
  await saveSystemSettings({ ...before, [key]: `/api/branding/${name}` });
  await audit(staff, `settings.${kind}`, undefined, { file: name });
  done();
  return { ok: true };
}

export async function removeBranding(kind: 'logo' | 'favicon'): Promise<void> {
  const staff = await staffOrThrow(true);
  const before = await getSystemSettings();
  const key = kind === 'logo' ? 'logoUrl' : 'faviconUrl';
  await saveSystemSettings({ ...before, [key]: null });
  await audit(staff, `settings.${kind}.remove`);
  done();
}

// ---------- SEO & analytics ----------

const SEO_TEXT_FIELDS = ['title', 'description', 'h1', 'canonical', 'ogTitle', 'ogDescription', 'ogImage', 'text'] as const;

export async function saveSeoAction(pageKey: string, locale: string, _prev: AdminResult, form: FormData): Promise<AdminResult> {
  const staff = await staffOrThrow(true);
  if (!PUBLIC_PAGES.some((p) => p.key === pageKey) || !isLocale(locale)) return { ok: false, error: 'page' };
  const entry: Partial<SeoEntry> = {};
  for (const k of SEO_TEXT_FIELDS) {
    const v = String(form.get(k) ?? '').trim().slice(0, k === 'text' ? 20000 : 500);
    if (v) entry[k] = v;
  }
  const canonical = entry.canonical;
  if (canonical && !/^(https?:\/\/|\/)/.test(canonical)) return { ok: false, error: 'canonical' };
  const robots = String(form.get('robots') ?? '');
  if (robots === 'index' || robots === 'noindex') entry.robots = robots;
  const sitemap = String(form.get('sitemap') ?? '');
  if (sitemap === 'yes' || sitemap === 'no') entry.sitemap = sitemap;
  const all = structuredClone(await getSeoSettings());
  all[pageKey] = { ...all[pageKey], [locale]: entry };
  await saveSeoSettings(all);
  await audit(staff, 'settings.seo', { type: 'page', id: `${locale}:${pageKey}` }, { fields: Object.keys(entry) });
  done();
  return { ok: true };
}

export async function saveAnalyticsAction(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  const staff = await staffOrThrow(true);
  const before = await getSystemSettings();
  const clean = (k: string, re: RegExp) => {
    const v = String(form.get(k) ?? '').trim();
    return v === '' || re.test(v) ? v : null;
  };
  const ga4Id = clean('ga4Id', /^G-[A-Z0-9]{4,20}$/i);
  const gtmId = clean('gtmId', /^GTM-[A-Z0-9]{4,20}$/i);
  const gscVerification = clean('gscVerification', /^[\w-]{10,100}$/);
  const contactEmail = clean('contactEmail', /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
  if (ga4Id === null || gtmId === null || gscVerification === null || contactEmail === null) return { ok: false, error: 'format' };
  const next = { ...before, ga4Id: ga4Id.toUpperCase(), gtmId: gtmId.toUpperCase(), gscVerification, contactEmail };
  await saveSystemSettings(next);
  const changed = (['ga4Id', 'gtmId', 'gscVerification', 'contactEmail'] as const).filter((k) => next[k] !== before[k]);
  await audit(staff, 'settings.analytics', undefined, { changed });
  done();
  return { ok: true };
}

// ---------- translations ----------

export async function saveTranslationsAction(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  const staff = await staffOrThrow(true);
  let paths: string[];
  try {
    paths = JSON.parse(String(form.get('paths') ?? '[]'));
  } catch {
    return { ok: false, error: 'paths' };
  }
  const current = structuredClone(await loadTranslations());
  const changed: string[] = [];
  for (const locale of LOCALES) {
    const builtIn = flattenMessages(getBuiltInMessages(locale));
    const own = { ...current[locale] };
    for (const path of paths) {
      if (!(path in builtIn)) continue;
      const raw = form.get(`${locale}:${path}`);
      if (raw === null) continue;
      const text = String(raw).replace(/\r\n/g, '\n').slice(0, 20000);
      const before = own[path];
      if (text.trim() === '' || text === builtIn[path]) delete own[path];
      else own[path] = text;
      if (own[path] !== before) changed.push(`${locale}:${path}`);
    }
    current[locale] = own;
  }
  if (changed.length) {
    await saveTranslations(current);
    await audit(staff, 'settings.translations', undefined, { changed: changed.slice(0, 50), count: changed.length });
  }
  done();
  return { ok: true };
}

// ---------- chat bad-word filter (moderators too) ----------

export async function saveChatFilterAction(_prev: AdminResult, form: FormData): Promise<AdminResult> {
  const staff = await staffOrThrow();
  const words = parseWordList(String(form.get('words') ?? ''));
  const allow = parseWordList(String(form.get('allow') ?? ''));
  const mode: ChatFilterMode = form.get('mode') === 'block' ? 'block' : 'mask';
  if (words.length > 5000 || allow.length > 2000) return { ok: false, error: 'too many words' };
  const before = await getChatFilter();
  await saveChatFilter({ words, allow, mode });
  await audit(staff, 'settings.chatFilter', undefined, {
    words: words.length,
    allow: allow.length,
    mode,
    modeBefore: before.mode,
  });
  return { ok: true };
}
