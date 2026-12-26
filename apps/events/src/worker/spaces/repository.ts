// SQL for event spaces and their guest lists. People and their access to the Events app are the hub's
// tables, which this app only reads.

import type { Role } from '@merhavia/auth';
import type { Access } from '../../shared/events';

export type SpaceRow = { id: number; name: string; role: Role | null; guests: number };

/** Someone on a space's guest list (`role` is set) or who could be added to it (`role` is null). */
export type PersonRow = { id: number; displayName: string; phone: string; role: Role | null; access: Access };

// With the viewer's own role in the space: null when they aren't on its guest list.
const SPACE = `
  SELECT s.id, s.name, m.role,
         (SELECT COUNT(*) FROM events_space_members g WHERE g.space_id = s.id) AS guests
    FROM events_spaces s
    LEFT JOIN events_space_members m ON m.space_id = s.id AND m.user_id = ?`;

export async function listAllSpaces(db: D1Database, viewerId: number): Promise<SpaceRow[]> {
  return (await db.prepare(`${SPACE} ORDER BY s.id`).bind(viewerId).all<SpaceRow>()).results;
}

export async function listSpacesOf(db: D1Database, viewerId: number): Promise<SpaceRow[]> {
  return (await db.prepare(`${SPACE} WHERE m.role IS NOT NULL ORDER BY s.id`).bind(viewerId).all<SpaceRow>()).results;
}

export function getSpace(db: D1Database, viewerId: number, spaceId: number): Promise<SpaceRow | null> {
  return db.prepare(`${SPACE} WHERE s.id = ?`).bind(viewerId, spaceId).first<SpaceRow>();
}

export async function insertSpace(db: D1Database, name: string, createdBy: number): Promise<number> {
  const insert = db.prepare('INSERT INTO events_spaces (name, created_by) VALUES (?, ?) RETURNING id');
  const row = await insert.bind(name, createdBy).first<{ id: number }>();
  return row!.id;
}

export async function setSpaceName(db: D1Database, spaceId: number, name: string): Promise<void> {
  await db.prepare('UPDATE events_spaces SET name = ? WHERE id = ?').bind(name, spaceId).run();
}

/** The Access of the person `u`: whoever was given it has it, and system admins (the same rule as roleIn in packages/auth). */
export const ACCESS = `
  CASE WHEN u.status <> 'disabled' AND EXISTS (
    SELECT 1 FROM hub_app_memberships a
     WHERE a.user_id = u.id AND (a.app = 'events' OR (a.app = 'hub' AND a.role = 'admin'))
  ) THEN u.status ELSE 'none' END`;

// The guest list, plus everyone else who has access to the Events app.
const PERSON = `
  SELECT u.id, u.display_name AS displayName, u.phone, m.role, ${ACCESS} AS access
    FROM hub_users u
    LEFT JOIN events_space_members m ON m.user_id = u.id AND m.space_id = ?
   WHERE (m.role IS NOT NULL OR access <> 'none')`;

export async function listPeople(db: D1Database, spaceId: number): Promise<PersonRow[]> {
  return (await db.prepare(`${PERSON} ORDER BY u.id`).bind(spaceId).all<PersonRow>()).results;
}

export function getPerson(db: D1Database, spaceId: number, userId: number): Promise<PersonRow | null> {
  return db.prepare(`${PERSON} AND u.id = ?`).bind(spaceId, userId).first<PersonRow>();
}

/** Puts a person on the guest list with this role, or takes them off it when `role` is null. */
export async function setRole(db: D1Database, spaceId: number, userId: number, role: Role | null): Promise<void> {
  const statement =
    role === null
      ? db.prepare('DELETE FROM events_space_members WHERE space_id = ? AND user_id = ?').bind(spaceId, userId)
      : db
          .prepare(
            `INSERT INTO events_space_members (space_id, user_id, role) VALUES (?, ?, ?)
             ON CONFLICT (space_id, user_id) DO UPDATE SET role = excluded.role`,
          )
          .bind(spaceId, userId, role);
  await statement.run();
}
