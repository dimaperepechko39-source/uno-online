import { redirect } from 'next/navigation';
import { db, schema } from './db';
import { getSession } from './session';

export type Role = 'user' | 'moderator' | 'admin';
export const ROLES: Role[] = ['user', 'moderator', 'admin'];

export function isStaff(role: unknown): role is 'moderator' | 'admin' {
  return role === 'moderator' || role === 'admin';
}

export interface Staff {
  id: string;
  nickname: string;
  role: 'moderator' | 'admin';
}

/** The signed-in moderator/admin, or null. */
export async function getStaff(): Promise<Staff | null> {
  const session = await getSession();
  const user = session?.user as { id: string; nickname?: string; name: string; role?: string; banned?: boolean } | undefined;
  if (!user || user.banned || !isStaff(user.role)) return null;
  return { id: user.id, nickname: user.nickname ?? user.name, role: user.role };
}

/** For admin pages: anyone else gets a 404-like redirect to the home page. */
export async function requireStaff(locale: string, adminOnly = false): Promise<Staff> {
  const staff = await getStaff();
  // Not signed in yet (e.g. opened from the shared admin on web.if.ua): sign in and come back.
  if (!staff && !(await getSession())) redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}/admin`)}`);
  if (!staff || (adminOnly && staff.role !== 'admin')) redirect(`/${locale}`);
  return staff;
}

/** Writes one line to the audit log. */
export async function audit(
  admin: Staff,
  action: string,
  target?: { type: string; id: string },
  details?: Record<string, unknown>,
): Promise<void> {
  await db.insert(schema.adminLogs).values({
    adminId: admin.id,
    action,
    targetType: target?.type ?? null,
    targetId: target?.id ?? null,
    details: details ?? null,
  });
}
