import { sql } from 'drizzle-orm';
import { db, dbReady } from '@/lib/server/db';

/** For the hosting platform's health check: 200 when the site and the database answer. */
export async function GET() {
  try {
    await dbReady();
    await db.execute(sql`select 1`);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
