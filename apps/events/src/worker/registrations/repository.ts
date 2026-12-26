// SQL for registrations: who is coming to an event.

import type { Access, EventPerson, Guest, Registration } from '../../shared/events';
import type { Household, Price } from '../../shared/settings';
import { ACCESS } from '../spaces/repository';

/** The columns of a registration `r` that may not be there. */
export const REGISTRATION = `
  r.adults, r.children, r.price AS registeredPrice, r.owed, r.cancelled_at IS NOT NULL AS isCancelled,
  CASE WHEN r.created_by <> r.user_id THEN (SELECT display_name FROM hub_users WHERE id = r.created_by) END AS addedBy`;

export type RegistrationRow = {
  adults: number | null; // null, like the others, when there is no registration
  children: number;
  registeredPrice: string;
  owed: number;
  isCancelled: number;
  addedBy: string | null;
};

export function registrationFrom(row: RegistrationRow): Registration | null {
  if (row.adults === null) return null;
  const { adults, children, owed, addedBy } = row;
  return { adults, children, price: JSON.parse(row.registeredPrice) as Price, owed, isCancelled: row.isCancelled === 1, addedBy };
}

/** Who is coming, in the order they registered. */
export async function listComing(db: D1Database, eventId: number): Promise<Guest[]> {
  const { results } = await db
    .prepare(
      `SELECT u.display_name AS displayName, r.adults, r.children
         FROM events_registrations r JOIN hub_users u ON u.id = r.user_id
        WHERE r.event_id = ? AND r.cancelled_at IS NULL
        ORDER BY r.id`,
    )
    .bind(eventId)
    .all<Guest>();
  return results;
}

type PersonRow = RegistrationRow & { id: number; displayName: string; phone: string; isGuest: number; access: Access };

// The space's guest list, and whoever registered and has left it since.
const PERSON = `
  SELECT u.id, u.display_name AS displayName, u.phone, m.role IS NOT NULL AS isGuest, ${ACCESS} AS access, ${REGISTRATION}
    FROM hub_users u
    LEFT JOIN events_space_members m ON m.user_id = u.id AND m.space_id = ?1
    LEFT JOIN events_registrations r ON r.user_id = u.id AND r.event_id = ?2
   WHERE (m.role IS NOT NULL OR r.id IS NOT NULL)`;

function personFrom(row: PersonRow): EventPerson {
  const { id, displayName, phone, access } = row;
  const isGuest = row.isGuest === 1;
  return { id, displayName, phone: isGuest ? phone : null, access, isGuest, registration: registrationFrom(row) };
}

type EventRef = { id: number; space: { id: number } };

export async function listPeople(db: D1Database, event: EventRef): Promise<EventPerson[]> {
  const { results } = await db.prepare(`${PERSON} ORDER BY u.id`).bind(event.space.id, event.id).all<PersonRow>();
  return results.map(personFrom);
}

export async function getPerson(db: D1Database, event: EventRef, userId: number): Promise<EventPerson | null> {
  const row = await db.prepare(`${PERSON} AND u.id = ?3`).bind(event.space.id, event.id, userId).first<PersonRow>();
  return row && personFrom(row);
}

/** The names of a space's admins, for whoever needs to ask one. */
export async function listOrganizers(db: D1Database, spaceId: number): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT u.display_name AS name FROM events_space_members m JOIN hub_users u ON u.id = m.user_id
        WHERE m.space_id = ? AND m.role = 'admin' ORDER BY u.id`,
    )
    .bind(spaceId)
    .all<{ name: string }>();
  return results.map((row) => row.name);
}

type NewNumbers = Household & { eventId: number; userId: number; price: Price; owed: number; savedBy: number };

/** Registers someone, changes their numbers, or registers them again after they cancelled. The first price stays. */
export async function saveRegistration(db: D1Database, registration: NewNumbers): Promise<void> {
  const { eventId, userId, adults, children, price, owed, savedBy } = registration;
  await db
    .prepare(
      `INSERT INTO events_registrations (event_id, user_id, adults, children, price, owed, created_by, updated_by)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)
       ON CONFLICT (event_id, user_id) DO UPDATE
          SET adults = excluded.adults, children = excluded.children, owed = excluded.owed, cancelled_at = NULL,
              updated_by = excluded.updated_by, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')`,
    )
    .bind(eventId, userId, adults, children, JSON.stringify(price), owed, savedBy)
    .run();
}

/** Does nothing if they aren't coming anyway. */
export async function cancelRegistration(db: D1Database, eventId: number, userId: number, savedBy: number): Promise<void> {
  await db
    .prepare(
      `UPDATE events_registrations
          SET cancelled_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now'),
              updated_by = ?3, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
        WHERE event_id = ?1 AND user_id = ?2 AND cancelled_at IS NULL`,
    )
    .bind(eventId, userId, savedBy)
    .run();
}
