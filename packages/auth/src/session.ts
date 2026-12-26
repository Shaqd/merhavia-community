import { readCookie, SESSION_COOKIE } from './cookies';
import { isoSeconds } from './time';
import { hashToken, isSessionToken } from './tokens';

export type Role = 'member' | 'admin';
export type Membership = { app: string; role: Role };

export type SignedInUser = {
  id: number;
  displayName: string;
  phone: string;
  email: string;
  memberships: Membership[];
};

/**
 * System admins have every permission in every app, without being given access to each one. They are
 * the people with the 'admin' role in the hub.
 */
export function isSystemAdmin({ memberships }: Pick<SignedInUser, 'memberships'>): boolean {
  return memberships.some((m) => m.app === 'hub' && m.role === 'admin');
}

/** The person's role in `app`, or null if they have no access to it. */
export function roleIn(user: Pick<SignedInUser, 'memberships'>, app: string): Role | null {
  if (isSystemAdmin(user)) return 'admin';
  return user.memberships.find((m) => m.app === app)?.role ?? null;
}

/**
 * The slice of D1 this package uses, so it doesn't depend on any app's generated types. An app
 * passes its `env.DB`. Only reads: shared packages write no tables (docs/DESIGN.md §3).
 */
export interface ReadOnlyDatabase {
  prepare(query: string): {
    bind(...values: unknown[]): {
      first<T>(): Promise<T | null>;
      all<T>(): Promise<{ results: T[] }>;
    };
  };
}

/**
 * The person signed in on this request, or null. Any app calls this directly against the shared
 * database, with no call to the hub. A session counts only while it hasn't expired and the person
 * is still active.
 */
export async function getSignedInUser(
  db: ReadOnlyDatabase,
  cookieHeader: string | null | undefined,
  now: Date,
): Promise<SignedInUser | null> {
  const token = readCookie(cookieHeader, SESSION_COOKIE);
  if (token === undefined || !isSessionToken(token)) return null;

  const user = await db
    .prepare(
      `SELECT u.id, u.display_name AS displayName, u.phone, u.email
         FROM hub_sessions s JOIN hub_users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active' AND u.email IS NOT NULL`,
    )
    .bind(await hashToken(token), isoSeconds(now))
    .first<Omit<SignedInUser, 'memberships'>>();
  if (user === null) return null;

  const { results } = await db
    .prepare('SELECT app, role FROM hub_app_memberships WHERE user_id = ? ORDER BY app')
    .bind(user.id)
    .all<Membership>();
  return { ...user, memberships: results };
}
