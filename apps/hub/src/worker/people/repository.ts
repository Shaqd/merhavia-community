// SQL for the admin's people pages. Writes are returned as statements, so the service can run
// several of them in one batch, which D1 applies as a single transaction.

import type { AppId, Membership, Role } from '@merhavia/auth';
import type { UserStatus } from '../sign-in/repository';

export type Person = {
  id: number;
  displayName: string;
  phone: string;
  email: string | null;
  status: UserStatus;
  createdAt: string;
  memberships: Membership[];
};

type PersonRow = Omit<Person, 'memberships'>;
type MembershipRow = Membership & { userId: number };

const PERSON = 'SELECT id, display_name AS displayName, phone, email, status, created_at AS createdAt FROM hub_users';
const MEMBERSHIP = 'SELECT user_id AS userId, app, role FROM hub_app_memberships';

export async function listPeople(db: D1Database): Promise<Person[]> {
  const [people, memberships] = await db.batch([
    db.prepare(`${PERSON} ORDER BY id`),
    db.prepare(`${MEMBERSHIP} ORDER BY app`),
  ]);
  return withMemberships(people!.results as PersonRow[], memberships!.results as MembershipRow[]);
}

export async function getPerson(db: D1Database, id: number): Promise<Person | null> {
  const [people, memberships] = await db.batch([
    db.prepare(`${PERSON} WHERE id = ?`).bind(id),
    db.prepare(`${MEMBERSHIP} WHERE user_id = ? ORDER BY app`).bind(id),
  ]);
  return withMemberships(people!.results as PersonRow[], memberships!.results as MembershipRow[])[0] ?? null;
}

/** A new person, invited: they have no email until they accept their invite. Returns the new id. */
export function insertPerson(db: D1Database, person: { displayName: string; phone: string }): D1PreparedStatement {
  return db
    .prepare("INSERT INTO hub_users (display_name, phone, status) VALUES (?, ?, 'invited') RETURNING id")
    .bind(person.displayName, person.phone);
}

/** Gives the person with this phone a role in an app, in the same batch that inserts them. */
export function insertRoleByPhone(db: D1Database, phone: string, app: AppId, role: Role): D1PreparedStatement {
  return db
    .prepare('INSERT INTO hub_app_memberships (user_id, app, role) SELECT id, ?, ? FROM hub_users WHERE phone = ?')
    .bind(app, role, phone);
}

export function setName(db: D1Database, id: number, displayName: string): D1PreparedStatement {
  return db.prepare('UPDATE hub_users SET display_name = ? WHERE id = ?').bind(displayName, id);
}

export function setPhone(db: D1Database, id: number, phone: string): D1PreparedStatement {
  return db.prepare('UPDATE hub_users SET phone = ? WHERE id = ?').bind(phone, id);
}

/** Sets a role in an app, or removes access when `role` is null. */
export function setRole(db: D1Database, id: number, app: AppId, role: Role | null): D1PreparedStatement {
  return role === null
    ? db.prepare('DELETE FROM hub_app_memberships WHERE user_id = ? AND app = ?').bind(id, app)
    : db
        .prepare(
          `INSERT INTO hub_app_memberships (user_id, app, role) VALUES (?, ?, ?)
           ON CONFLICT (user_id, app) DO UPDATE SET role = excluded.role`,
        )
        .bind(id, app, role);
}

/** Disables a person and signs them out on every device. */
export function disable(db: D1Database, id: number): D1PreparedStatement[] {
  return [
    db.prepare("UPDATE hub_users SET status = 'disabled' WHERE id = ?").bind(id),
    db.prepare('DELETE FROM hub_sessions WHERE user_id = ?').bind(id),
  ];
}

/** Undoes disable: back to active if they had confirmed an email, otherwise back to invited. */
export function enable(db: D1Database, id: number): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE hub_users SET status = CASE WHEN email IS NULL THEN 'invited' ELSE 'active' END
        WHERE id = ? AND status = 'disabled'`,
    )
    .bind(id);
}

/** True for the error D1 raises when a write would give two people the same phone number. */
export function isPhoneTaken(error: unknown): boolean {
  return error instanceof Error && /UNIQUE constraint failed: hub_users\.phone/.test(error.message);
}

function withMemberships(people: PersonRow[], memberships: MembershipRow[]): Person[] {
  return people.map((person) => ({
    ...person,
    memberships: memberships.filter((m) => m.userId === person.id).map(({ app, role }) => ({ app, role })),
  }));
}
