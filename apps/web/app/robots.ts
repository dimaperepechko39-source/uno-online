import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { LOCALES } from '@/lib/i18n';
import { BASE_URL } from '@/lib/server/env';

/** robots.txt. Private pages are also protected by sign-in and marked noindex, not only listed here. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  // Per request, so the site address comes from the running server's settings, not the build.
  await connection();
  const privatePaths = ['admin', 'profile', 'room', 'login', 'forgot-password', 'reset-password'];
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/overlay/', ...LOCALES.flatMap((l) => privatePaths.map((p) => `/${l}/${p}`))],
    },
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
