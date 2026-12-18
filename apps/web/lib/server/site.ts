import { connection } from 'next/server';
import { getGameSettings, getSystemSettings } from './settings';

/** Site-wide settings for layouts. connection() first: the page is rendered per request, never at build time. */
export async function getSiteSettings() {
  await connection();
  const [system, game] = await Promise.all([getSystemSettings(), getGameSettings()]);
  return { system, game };
}
