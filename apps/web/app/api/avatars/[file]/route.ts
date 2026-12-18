import { readFile } from 'node:fs/promises';
import { dataPath } from '@/lib/server/env';

const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const match = file.match(/^[\w-]+\.(png|jpg|webp)$/);
  if (!match) return new Response('Not found', { status: 404 });
  try {
    const bytes = await readFile(dataPath('avatars', file));
    return new Response(bytes, {
      headers: {
        'Content-Type': TYPES[match[1]!]!,
        // File names are unique per upload, so they can be cached for good.
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
