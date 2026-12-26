import { isRecord } from '@merhavia/auth';
import { STATUS_CHANGES, type EventDates, type EventStatus, type SpaceEvent } from '../../shared/events';
import type { Viewer } from '../guard';
import type { Result } from '../http';
import { parseSettings } from '../settings';
import { getSpace, managedSpace, type Space } from '../spaces/service';
import * as templates from '../templates/repository';
import type { Template } from '../templates/repository';
import * as repo from './repository';
import type { NewEvent } from './repository';

// Who can do what with events (docs/DESIGN.md §6):
// - Whoever manages a space creates and changes its events, and sees all of them.
// - Its members see the open ones, until they are past.
// To anyone else, an event answers as if it didn't exist. The SQL in repository.ts decides what is seen.

/** Who is asking, and today's date in Israel. */
type Asking = { viewer: Viewer; today: string };

/** Everyone's own: the events of all the spaces they can see. */
export function listEvents(db: D1Database, asking: Asking, past: boolean): Promise<SpaceEvent[]> {
  return repo.listEvents(db, asking, past);
}

export async function listEventsOf(
  db: D1Database,
  asking: Asking,
  spaceId: number,
): Promise<Result<{ upcoming: SpaceEvent[]; past: SpaceEvent[] }>> {
  const [space, upcoming, past] = await Promise.all([
    getSpace(db, asking.viewer, spaceId),
    repo.listEvents(db, asking, false, spaceId),
    repo.listEvents(db, asking, true, spaceId),
  ]);
  return space.ok ? { ok: true, data: { upcoming, past } } : space;
}

export async function getEvent(db: D1Database, asking: Asking, id: number): Promise<Result<SpaceEvent>> {
  const event = await repo.getEvent(db, asking, id);
  return event === null ? { ok: false, error: 'not-found' } : { ok: true, data: event };
}

/** The event, if this person may manage it. Every change of an event goes through here. */
async function managedEvent(db: D1Database, asking: Asking, id: number): Promise<Result<SpaceEvent>> {
  const event = await getEvent(db, asking, id);
  return event.ok && !event.data.canManage ? { ok: false, error: 'forbidden' } : event;
}

/** What a new event in this space can start from. A common template the space has a copy of is left out. */
export async function newEventChoices(
  db: D1Database,
  asking: Asking,
  spaceId: number,
): Promise<Result<{ space: Space; lastEvent: SpaceEvent | null; templates: Template[]; common: Template[] }>> {
  const [space, lastEvent, own, common] = await Promise.all([
    managedSpace(db, asking.viewer, spaceId),
    repo.lastEvent(db, asking, spaceId),
    templates.listOfSpace(db, spaceId),
    templates.listCommonNotIn(db, spaceId),
  ]);
  if (!space.ok) return space;
  return { ok: true, data: { space: space.data, lastEvent, templates: own.filter((t) => !t.hidden), common } };
}

/** Creates a draft. Its type is that of what it starts from; everything else comes from the form. */
export async function createEvent(
  db: D1Database,
  asking: Asking,
  spaceId: number,
  body: Record<string, unknown>,
): Promise<Result<SpaceEvent>> {
  const space = await managedSpace(db, asking.viewer, spaceId);
  if (!space.ok) return space;
  const source = await findSource(db, asking, spaceId, body.from);
  if (source === null) return { ok: false, error: 'not-found' };
  const dates = parseDates(body);
  if (!dates.ok) return dates;
  if (dates.data.day < asking.today) return { ok: false, error: 'invalid-day' };
  const settings = parseSettings(source.type, body.settings);
  if (!settings.ok) return settings;

  const id = await repo.insertEvent(db, {
    ...source,
    spaceId,
    dates: dates.data,
    settings: settings.data,
    createdBy: asking.viewer.id,
  });
  return getEvent(db, asking, id);
}

/** Changes what the form holds: the dates and the settings together. The day may be a past one, to correct a record. */
export async function updateEvent(
  db: D1Database,
  asking: Asking,
  id: number,
  body: Record<string, unknown>,
): Promise<Result<SpaceEvent>> {
  const event = await managedEvent(db, asking, id);
  if (!event.ok) return event;
  if (event.data.status === 'closed' || event.data.status === 'cancelled') return { ok: false, error: 'event-over' };
  const dates = parseDates(body);
  if (!dates.ok) return dates;
  const settings = parseSettings(event.data.type, body.settings);
  if (!settings.ok) return settings;
  await repo.updateEvent(db, id, { dates: dates.data, settings: settings.data, updatedBy: asking.viewer.id });
  return getEvent(db, asking, id);
}

/** Publishes, closes, cancels or reopens an event. */
export async function setStatus(db: D1Database, asking: Asking, id: number, to: unknown): Promise<Result<SpaceEvent>> {
  const event = await managedEvent(db, asking, id);
  if (!event.ok) return event;
  const from = event.data.status;
  if (!canChange(from, to)) return { ok: false, error: 'invalid-status' };
  const changed = await repo.setStatus(db, id, { from, to, updatedBy: asking.viewer.id });
  return changed ? getEvent(db, asking, id) : { ok: false, error: 'invalid-status' };
}

function canChange(from: EventStatus, to: unknown): to is EventStatus {
  return (STATUS_CHANGES[from] as readonly unknown[]).includes(to);
}

/** Finds what the new event starts from, if this space may start from it. */
async function findSource(
  db: D1Database,
  asking: Asking,
  spaceId: number,
  from: unknown,
): Promise<Pick<NewEvent, 'type' | 'from'> | null> {
  if (!isRecord(from)) return null;
  if (typeof from.event === 'number') {
    const event = await repo.getEvent(db, asking, from.event);
    return event?.space.id === spaceId ? { type: event.type, from: { event: event.id } } : null;
  }
  if (typeof from.template !== 'number') return null;
  const template = await templates.getTemplate(db, from.template);
  if (template === null || template.hidden) return null;
  if (template.spaceId === null) return { type: template.type, from: { commonTemplate: template.id } };
  return template.spaceId === spaceId ? { type: template.type, from: { template: template.id } } : null;
}

function parseDates({ day, time, registerBy }: Record<string, unknown>): Result<EventDates> {
  if (!isDay(day)) return { ok: false, error: 'invalid-day' };
  if (time !== null && !isTime(time)) return { ok: false, error: 'invalid-time' };
  // Registering can't stay open after the event.
  if (registerBy !== null && !(isDay(registerBy) && registerBy <= day)) return { ok: false, error: 'invalid-register-by' };
  return { ok: true, data: { day, time, registerBy } };
}

/** A real date, written 2027-01-15: not 2027-02-30. */
function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function isTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}
