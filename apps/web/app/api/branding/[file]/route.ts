import { readFile } from 'node:fs/promises';
import { dataPath } from '@/lib/server/env';

const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml' };

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const match = file.match(/^(?:logo|favicon)-[a-f0-9]+\.(png|jpg|webp|svg)$/);
  if (!match) return new Response('Not found', { status: 404 });
  try {
    const bytes = await readFile(dataPath('branding', file));
    return new Response(bytes, {
      headers: {
        'Content-Type': TYPES[match[1]!]!,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        // An uploaded SVG must never run scripts, even when opened directly.
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
