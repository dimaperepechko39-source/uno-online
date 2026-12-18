import { toNextJsHandler } from 'better-auth/next-js';
import { getAuth } from '@/lib/server/auth';
import { dbReady } from '@/lib/server/db';

async function handler() {
  await dbReady();
  return toNextJsHandler(await getAuth());
}

export async function GET(request: Request) {
  return (await handler()).GET(request);
}

export async function POST(request: Request) {
  return (await handler()).POST(request);
}
