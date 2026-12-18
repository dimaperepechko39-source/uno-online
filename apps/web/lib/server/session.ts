import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from './auth';
import { dbReady } from './db';

export async function getSession() {
  // headers() first: it marks the page as dynamic before the database is touched.
  const h = await headers();
  await dbReady();
  return auth.api.getSession({ headers: h });
}

/** The signed-in user, or a redirect to the login page. */
export async function requireSession(locale: string) {
  const session = await getSession();
  if (!session) redirect(`/${locale}/login`);
  return session;
}
