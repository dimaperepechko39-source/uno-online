import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { dbReady } from '@/lib/server/db';
import { SSO_CLIENT_ID, SSO_CLIENT_SECRET } from '@/lib/server/env';
import { applySsoState } from '@/lib/server/sso';

export const dynamic = 'force-dynamic';

const sha = (s: string) => Buffer.from(createHash('sha256').update(s).digest('hex'));

/** Only web.if.ua knows this game's secret (the same one it uses for sign-in). */
function fromPortal(req: Request): boolean {
  const header = req.headers.get('authorization') ?? '';
  if (!header.startsWith('Basic ') || !SSO_CLIENT_SECRET) return false;
  const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
  const i = decoded.indexOf(':');
  if (i < 1) return false;
  const id = decodeURIComponent(decoded.slice(0, i));
  const secret = decodeURIComponent(decoded.slice(i + 1));
  return id === SSO_CLIENT_ID && timingSafeEqual(sha(secret), sha(SSO_CLIENT_SECRET));
}

/** The shared admin on web.if.ua changed a player: nickname, role or ban. */
export async function POST(req: Request) {
  if (!fromPortal(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { sub?: unknown; nickname?: unknown; role?: unknown; banned?: unknown } | null;
  if (!body || typeof body.sub !== 'string') return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  await dbReady();
  const found = await applySsoState({
    sub: body.sub,
    nickname: typeof body.nickname === 'string' ? body.nickname : undefined,
    role: typeof body.role === 'string' ? body.role : undefined,
    banned: typeof body.banned === 'boolean' ? body.banned : undefined,
  });
  return NextResponse.json({ found });
}
