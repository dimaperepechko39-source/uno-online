import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db, dbReady, schema } from './db';
import { authSecret } from './env';

// ---------- game rules ----------

export interface GameSettings {
  minPlayers: number;
  maxPlayers: number;
  initialHandSize: number;
  turnSeconds: number;
  unoPenalty: number;
  allowPublicRooms: boolean;
  allowPrivateRooms: boolean;
  soundsEnabled: boolean;
  animationsEnabled: boolean;
  maintenance: boolean;
  /** Optional house rules; empty = classic rules. Kept separate so classic games never change. */
  houseRules: Record<string, boolean>;
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  minPlayers: 2,
  maxPlayers: 10,
  initialHandSize: 7,
  turnSeconds: 30,
  unoPenalty: 2,
  allowPublicRooms: true,
  allowPrivateRooms: true,
  soundsEnabled: true,
  animationsEnabled: true,
  maintenance: false,
  houseRules: {},
};

/** Limits that keep the game valid whatever an admin types. */
export function clampGameSettings(s: GameSettings): GameSettings {
  const int = (v: unknown, min: number, max: number, def: number) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
  };
  const minPlayers = int(s.minPlayers, 2, 10, 2);
  const maxPlayers = int(s.maxPlayers, minPlayers, 10, 10);
  // 108 cards: keep enough in the deck for the largest table.
  const maxHand = Math.floor(100 / maxPlayers);
  return {
    ...s,
    minPlayers,
    maxPlayers,
    initialHandSize: int(s.initialHandSize, 1, Math.min(15, maxHand), Math.min(7, maxHand)),
    turnSeconds: int(s.turnSeconds, 10, 300, 30),
    unoPenalty: int(s.unoPenalty, 0, 6, 2),
    allowPublicRooms: Boolean(s.allowPublicRooms),
    allowPrivateRooms: Boolean(s.allowPrivateRooms),
    soundsEnabled: Boolean(s.soundsEnabled),
    animationsEnabled: Boolean(s.animationsEnabled),
    maintenance: Boolean(s.maintenance),
    houseRules: s.houseRules ?? {},
  };
}

// ---------- site settings ----------

export interface Localized {
  uk: string;
  en: string;
}

export interface SystemSettings {
  projectName: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  /** Replaces the built-in rules page when not empty. */
  rulesText: Localized;
  maintenanceMessage: Localized;
  /** Banner shown on every page when not empty. */
  announcement: Localized;
  emailSignupEnabled: boolean;
  googleEnabled: boolean;
  twitchEnabled: boolean;
}

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  projectName: 'UNO Online',
  logoUrl: null,
  faviconUrl: null,
  rulesText: { uk: '', en: '' },
  maintenanceMessage: {
    uk: 'Сайт на технічному обслуговуванні. Спробуйте трохи пізніше.',
    en: 'The site is under maintenance. Please come back a bit later.',
  },
  announcement: { uk: '', en: '' },
  emailSignupEnabled: true,
  googleEnabled: true,
  twitchEnabled: true,
};

/** Secret settings: never sent to the browser, stored encrypted. Empty = use the environment variable. */
export interface SecretSettings {
  googleClientId: string;
  googleClientSecret: string;
  twitchClientId: string;
  twitchClientSecret: string;
  smtpHost: string;
  smtpPort: string;
  smtpSecure: string;
  smtpUser: string;
  smtpPassword: string;
  mailFrom: string;
}

export const SECRET_KEYS: (keyof SecretSettings)[] = [
  'googleClientId',
  'googleClientSecret',
  'twitchClientId',
  'twitchClientSecret',
  'smtpHost',
  'smtpPort',
  'smtpSecure',
  'smtpUser',
  'smtpPassword',
  'mailFrom',
];

const ENV_FOR: Record<keyof SecretSettings, string> = {
  googleClientId: 'GOOGLE_CLIENT_ID',
  googleClientSecret: 'GOOGLE_CLIENT_SECRET',
  twitchClientId: 'TWITCH_CLIENT_ID',
  twitchClientSecret: 'TWITCH_CLIENT_SECRET',
  smtpHost: 'SMTP_HOST',
  smtpPort: 'SMTP_PORT',
  smtpSecure: 'SMTP_SECURE',
  smtpUser: 'SMTP_USER',
  smtpPassword: 'SMTP_PASSWORD',
  mailFrom: 'MAIL_FROM',
};

function key(): Buffer {
  return createHash('sha256').update(`uno-settings:${authSecret()}`).digest();
}

function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64')).join('.');
}

function decrypt(value: string): string {
  try {
    const [iv, tag, data] = value.split('.').map((p) => Buffer.from(p, 'base64'));
    const decipher = createDecipheriv('aes-256-gcm', key(), iv!);
    decipher.setAuthTag(tag!);
    return Buffer.concat([decipher.update(data!), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

// ---------- cache & storage ----------

interface Cache {
  game?: GameSettings;
  system?: SystemSettings;
  secrets?: SecretSettings;
  version: number;
}

const g = globalThis as unknown as { unoSettings?: Cache };
const cache: Cache = (g.unoSettings ??= { version: 0 });

/** Increments whenever settings change; lets auth and mail rebuild themselves. */
export function settingsVersion(): number {
  return cache.version;
}

async function readAll(table: typeof schema.gameSettings | typeof schema.systemSettings): Promise<Record<string, unknown>> {
  await dbReady();
  const rows = await db.select().from(table);
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

async function writeAll(table: typeof schema.gameSettings | typeof schema.systemSettings, values: Record<string, unknown>) {
  await dbReady();
  for (const [k, value] of Object.entries(values)) {
    // A cleared value (e.g. no logo) is stored as a missing row, so the default applies.
    if (value === null || value === undefined) {
      await db.delete(table).where(eq(table.key, k));
      continue;
    }
    await db
      .insert(table)
      .values({ key: k, value: value as object, updatedAt: new Date() })
      .onConflictDoUpdate({ target: table.key, set: { value: value as object, updatedAt: new Date() } });
  }
}

export async function getGameSettings(): Promise<GameSettings> {
  if (!cache.game) cache.game = clampGameSettings({ ...DEFAULT_GAME_SETTINGS, ...(await readAll(schema.gameSettings)) } as GameSettings);
  return cache.game;
}

/** Last loaded game settings without waiting (defaults before the first load). */
export function gameSettingsSync(): GameSettings {
  return cache.game ?? DEFAULT_GAME_SETTINGS;
}

export async function saveGameSettings(next: GameSettings): Promise<GameSettings> {
  const clean = clampGameSettings(next);
  await writeAll(schema.gameSettings, clean as unknown as Record<string, unknown>);
  cache.game = clean;
  cache.version++;
  return clean;
}

export async function getSystemSettings(): Promise<SystemSettings> {
  if (!cache.system) {
    const all = await readAll(schema.systemSettings);
    const own = Object.fromEntries(Object.entries(all).filter(([k]) => !k.startsWith('secret:')));
    cache.system = { ...DEFAULT_SYSTEM_SETTINGS, ...own } as SystemSettings;
  }
  return cache.system;
}

export async function saveSystemSettings(next: SystemSettings): Promise<void> {
  await writeAll(schema.systemSettings, next as unknown as Record<string, unknown>);
  cache.system = next;
  cache.version++;
}

/** Secrets from the admin panel, falling back to environment variables. */
export async function getSecrets(): Promise<SecretSettings> {
  if (!cache.secrets) {
    const all = await readAll(schema.systemSettings);
    cache.secrets = Object.fromEntries(
      SECRET_KEYS.map((k) => {
        const stored = all[`secret:${k}`];
        const value = typeof stored === 'string' && stored ? decrypt(stored) : '';
        return [k, value || process.env[ENV_FOR[k]] || ''];
      }),
    ) as unknown as SecretSettings;
  }
  return cache.secrets;
}

/** Saves only the secrets that were filled in; "-" clears one (falls back to the environment). */
export async function saveSecrets(changes: Partial<SecretSettings>): Promise<string[]> {
  const values: Record<string, string> = {};
  for (const k of SECRET_KEYS) {
    const v = changes[k]?.trim();
    if (!v) continue;
    values[`secret:${k}`] = v === '-' ? '' : encrypt(v);
  }
  if (Object.keys(values).length) {
    await writeAll(schema.systemSettings, values);
    cache.secrets = undefined;
    cache.version++;
  }
  return Object.keys(values).map((k) => k.slice('secret:'.length));
}

/** "••••1234" style hint for the admin panel; the real value never leaves the server. */
export function maskSecret(value: string): string {
  if (!value) return '';
  return value.length <= 6 ? '••••' : `••••${value.slice(-4)}`;
}
