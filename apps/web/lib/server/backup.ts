import { cp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { dbReady, embeddedDb } from './db';
import { dataPath } from './env';

const DAY = 24 * 60 * 60 * 1000;

/**
 * Daily backups of the embedded database (and uploaded avatars/logos) into BACKUP_DIR.
 * The database copy is made by PGlite itself, so it is consistent while the site runs.
 * With a real PostgreSQL (DATABASE_URL) use pg_dump instead; this does nothing then.
 */
export function startBackups(dir: string, keep = 14): void {
  const run = () => backupNow(dir, keep).catch((e) => console.error('Backup failed', e));
  setTimeout(run, 60_000);
  setInterval(run, DAY).unref();
}

export async function backupNow(dir: string, keep = 14): Promise<string | null> {
  await dbReady();
  const pg = embeddedDb();
  if (!pg) return null;
  await mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 10);
  const file = path.join(dir, `uno-db-${stamp}.tar.gz`);
  const dump = await pg.dumpDataDir('gzip');
  await writeFile(file, Buffer.from(await dump.arrayBuffer()));
  for (const sub of ['avatars', 'branding']) {
    const from = dataPath(sub);
    if (existsSync(from)) await cp(from, path.join(dir, `uno-files-${stamp}`, sub), { recursive: true });
  }
  // Keep the newest `keep` days.
  const names = (await readdir(dir)).filter((n) => n.startsWith('uno-')).sort();
  const days = [...new Set(names.map((n) => n.match(/\d{4}-\d{2}-\d{2}/)?.[0]).filter(Boolean))].sort();
  for (const old of days.slice(0, Math.max(0, days.length - keep))) {
    for (const n of names.filter((x) => x.includes(old!))) await rm(path.join(dir, n), { recursive: true, force: true });
  }
  console.log(`  Backup saved: ${file}`);
  return file;
}
