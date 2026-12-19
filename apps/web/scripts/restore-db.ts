/**
 * Restores the embedded database from a backup made by the server (uno-db-YYYY-MM-DD.tar.gz).
 * Stop the site first, then:  npx tsx scripts/restore-db.ts /path/to/uno-db-2026-12-18.tar.gz
 * The current database folder is kept next to it as pglite-before-restore-<time>.
 */
import { readFile, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { dataPath } from '../lib/server/env';

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error('Usage: npx tsx scripts/restore-db.ts <backup.tar.gz>');
  const target = dataPath('pglite');
  if (existsSync(target)) {
    const aside = dataPath(`pglite-before-restore-${Date.now()}`);
    await rename(target, aside);
    console.log(`Current database moved to ${aside}`);
  }
  const blob = new Blob([await readFile(file)]);
  const pg = new PGlite(target, { loadDataDir: blob });
  const { rows } = await pg.query<{ n: number }>('select count(*)::int as n from users');
  console.log(`Restored. Users in the backup: ${rows[0]?.n}`);
  await pg.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
