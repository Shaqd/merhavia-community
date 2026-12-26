// SQL for events.

import type { EventDates, EventStatus, SpaceEvent } from '../../shared/events';
import { DEFAULT_MEMBERS_SEE, type EventType, type Settings } from '../../shared/settings';
import type { Asking } from '../http';
import { REGISTRATION, registrationFrom, type RegistrationRow } from '../registrations/repository';
import { copyStatement } from '../templates/repository';

type Row = EventDates & RegistrationRow & {
  id: number;
  spaceId: number;
  spaceName: string;
  type: EventType;
  status: EventStatus;
  title: string;
  location: string;
  about: string;
  details: string;
  canManage: number;
  isGuest: number;
  isPast: number;
  isRegistrationOpen: number;
};

// The events a person may see, and no others (docs/DESIGN.md §6). Those who manage the space see all of its events.
// Its members see the open ones until they are past. Whoever registered for an event always sees it, whatever became
// of it or of their place in the space. Every read goes through here, so no answer can leak one.
const SEEN = `
  SELECT e.id, e.space_id AS spaceId, s.name AS spaceName, e.type, e.status, e.title, e.day, e.time,
         e.register_by AS registerBy, e.location, e.about, e.details,
         (?1 OR COALESCE(m.role = 'admin', 0)) AS canManage,
         m.role IS NOT NULL AS isGuest,
         (e.status IN ('closed', 'cancelled') OR e.day < ?3) AS isPast,
         (e.status = 'open' AND COALESCE(e.register_by, e.day) >= ?3) AS isRegistrationOpen,
         ${REGISTRATION}
    FROM events_events e
    JOIN events_spaces s ON s.id = e.space_id
    LEFT JOIN events_space_members m ON m.space_id = e.space_id AND m.user_id = ?2
    LEFT JOIN events_registrations r ON r.event_id = e.id AND r.user_id = ?2
   WHERE (canManage
          OR (m.role = 'member' AND e.status = 'open' AND NOT isPast)
          OR r.id IS NOT NULL)`;

const SOONEST_FIRST = 'ORDER BY e.day, e.time, e.id';
const LATEST_FIRST = 'ORDER BY e.day DESC, e.time DESC, e.id DESC';

function seen(db: D1Database, { viewer, today }: Asking, rest: string, ...values: number[]): D1PreparedStatement {
  return db.prepare(`${SEEN} ${rest}`).bind(Number(viewer.isCommunityAdmin), viewer.id, today, ...values);
}

/** The JSON column: the settings that have no column of their own. */
function detailsOf({ price, extras, membersSee }: Settings): string {
  return JSON.stringify({ price, extras, membersSee });
}

function fromRow(row: Row): SpaceEvent {
  const { id, spaceId, spaceName, type, status, title, day, time, registerBy, location, about } = row;
  // Events saved before there were switches for what members see don't have them.
  const { price, extras, membersSee = DEFAULT_MEMBERS_SEE } = JSON.parse(row.details) as Pick<Settings, 'price' | 'extras'> &
    Partial<Pick<Settings, 'membersSee'>>;
  return {
    id,
    space: { id: spaceId, name: spaceName },
    type,
    status,
    day,
    time,
    registerBy,
    settings: { title, location, about, price, extras, membersSee },
    isPast: row.isPast === 1,
    isRegistrationOpen: row.isRegistrationOpen === 1,
    canManage: row.canManage === 1,
    isGuest: row.isGuest === 1,
    mine: registrationFrom(row),
  };
}

/** Upcoming events soonest first, or past ones latest first: from every space, or from one. */
export async function listEvents(db: D1Database, asking: Asking, past: boolean, spaceId?: number): Promise<SpaceEvent[]> {
  const order = past ? LATEST_FIRST : SOONEST_FIRST;
  const statement =
    spaceId === undefined
      ? seen(db, asking, `AND isPast = ?4 ${order}`, Number(past))
      : seen(db, asking, `AND isPast = ?4 AND e.space_id = ?5 ${order}`, Number(past), spaceId);
  return (await statement.all<Row>()).results.map(fromRow);
}

export async function getEvent(db: D1Database, asking: Asking, id: number): Promise<SpaceEvent | null> {
  const row = await seen(db, asking, 'AND e.id = ?4', id).first<Row>();
  return row && fromRow(row);
}

/** The space's most recent event that wasn't cancelled, for a new one to start from. */
export async function lastEvent(db: D1Database, asking: Asking, spaceId: number): Promise<SpaceEvent | null> {
  const row = await seen(db, asking, `AND e.space_id = ?4 AND e.status <> 'cancelled' ${LATEST_FIRST} LIMIT 1`, spaceId).first<Row>();
  return row && fromRow(row);
}

export type NewEvent = {
  spaceId: number;
  type: EventType;
  dates: EventDates;
  settings: Settings;
  createdBy: number;
  /** One of these. A common template is first copied into the space, and the event starts from the copy. */
  from: { template: number } | { commonTemplate: number } | { event: number };
};

export async function insertEvent(db: D1Database, event: NewEvent): Promise<number> {
  const { spaceId, type, createdBy, from } = event;
  const { day, time, registerBy } = event.dates;
  const { title, location, about } = event.settings;
  const isCommon = 'commonTemplate' in from;
  const fromEvent = 'event' in from ? from.event : null;
  const fromTemplate = isCommon ? from.commonTemplate : 'template' in from ? from.template : null;
  const insert = db
    .prepare(
      `INSERT INTO events_events (space_id, type, title, day, time, register_by, location, about, details,
                                  from_event_id, from_template_id, created_by, updated_by)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10,
               ${isCommon ? '(SELECT MAX(id) FROM events_templates WHERE space_id = ?1 AND origin_id = ?11)' : '?11'}, ?12, ?12)
       RETURNING id`,
    )
    .bind(spaceId, type, title, day, time, registerBy, location, about, detailsOf(event.settings), fromEvent, fromTemplate, createdBy);
  // A batch is one transaction, so there is never a copy without its event.
  const statements = isCommon ? [copyStatement(db, { from: from.commonTemplate, spaceId, createdBy }), insert] : [insert];
  const results = await db.batch<{ id: number }>(statements);
  return results.at(-1)!.results[0]!.id;
}

export async function updateEvent(
  db: D1Database,
  id: number,
  { dates, settings, updatedBy }: { dates: EventDates; settings: Settings; updatedBy: number },
): Promise<void> {
  const { title, location, about } = settings;
  await db
    .prepare(
      `UPDATE events_events
          SET title = ?, day = ?, time = ?, register_by = ?, location = ?, about = ?, details = ?,
              updated_by = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
        WHERE id = ?`,
    )
    .bind(title, dates.day, dates.time, dates.registerBy, location, about, detailsOf(settings), updatedBy, id)
    .run();
}

/** Changes the status if it is still `from`, and says whether it was: two organizers may press at once. */
export async function setStatus(
  db: D1Database,
  id: number,
  { from, to, updatedBy }: { from: EventStatus; to: EventStatus; updatedBy: number },
): Promise<boolean> {
  const { meta } = await db
    .prepare(
      `UPDATE events_events SET status = ?1, updated_by = ?2, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
        WHERE id = ?3 AND status = ?4
          AND NOT (?1 = 'draft' AND EXISTS (SELECT 1 FROM events_registrations WHERE event_id = ?3))`,
    )
    .bind(to, updatedBy, id, from)
    .run();
  return meta.changes === 1;
}
