import { israelDay } from '@merhavia/auth';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { STATUS_CHANGES, type EventStatus, type SpaceEvent } from '../src/shared/events';
import { ADULTS, addSpaces, cookieFor, DANA, FAMILIES, GAL, NOA, NOT_FOUND, resetDatabase, send, YOSSI } from './helpers';

const COMMON = 1;
const HIDDEN = 2;
const ADULTS_OWN = 3;
const FAMILIES_OWN = 4;

const SETTINGS = { title: 'BBQ', location: 'The park', about: '', price: { kind: 'fixed', amount: 20_000 }, extras: {} };

/** A date this many days from today, in Israel. */
function inDays(days: number): string {
  const date = new Date(`${israelDay(new Date())}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** What the form for a new event sends, starting from the adults' own template. */
const NEW = { from: { template: ADULTS_OWN }, day: inDays(7), time: null, registerBy: null, settings: SETTINGS };

let gal: string;
let dana: string;
let noa: string;
let yossi: string;

beforeEach(async () => {
  await resetDatabase();
  await addSpaces();
  const template = env.DB.prepare('INSERT INTO events_templates (id, space_id, name, type, settings, hidden) VALUES (?, ?, ?, ?, ?, ?)');
  const settings = JSON.stringify(SETTINGS);
  await env.DB.batch([
    template.bind(COMMON, null, 'Common', 'byo_bbq', JSON.stringify({ ...SETTINGS, extras: { grills: 3 } }), 0),
    template.bind(HIDDEN, null, 'Old', 'shared_bbq', settings, 1),
    template.bind(ADULTS_OWN, ADULTS, 'Ours', 'shared_bbq', settings, 0),
    template.bind(FAMILIES_OWN, FAMILIES, 'Theirs', 'shared_bbq', settings, 0),
  ]);
  gal = await cookieFor(GAL);
  dana = await cookieFor(DANA);
  noa = await cookieFor(NOA);
  yossi = await cookieFor(YOSSI);
});

type Row = { space?: number; status?: EventStatus; day?: string; time?: string | null; title?: string };

/** Puts an event straight into the database and returns its id. */
async function addEvent({ space = ADULTS, status = 'open', day = inDays(7), time = null, title = 'BBQ' }: Row = {}): Promise<number> {
  const row = await env.DB.prepare(
    `INSERT INTO events_events (space_id, type, title, day, time, location, about, status, details, created_by, updated_by)
     VALUES (?1, 'shared_bbq', ?2, ?3, ?4, 'The park', '', ?5, ?6, ?7, ?7) RETURNING id`,
  )
    .bind(space, title, day, time, status, JSON.stringify({ price: SETTINGS.price, extras: {} }), DANA)
    .first<{ id: number }>();
  return row!.id;
}

/** A request that should work, and the event in its answer. */
async function eventFrom(method: string, path: string, cookie: string, body?: unknown): Promise<SpaceEvent> {
  const [status, answer] = await send(method, path, cookie, body);
  expect([status < 300, answer]).toEqual([true, { event: expect.anything() }]);
  return (answer as { event: SpaceEvent }).event;
}

async function idsAt(path: string, cookie: string): Promise<number[]> {
  return ((await send('GET', path, cookie))[1] as { events: SpaceEvent[] }).events.map((e) => e.id);
}

async function stored(id: number): Promise<Record<string, unknown>> {
  return (await env.DB.prepare('SELECT * FROM events_events WHERE id = ?').bind(id).first())!;
}

describe('who can do what with events', () => {
  // Every role against every action. An outsider has access to Events but isn't on the space's guest list.
  const ACTIONS: Record<string, { organizers: number; member: number; request: (space: number) => Promise<[string, string, unknown?]> }> = {
    'see an open event': { organizers: 200, member: 200, request: async (space) => ['GET', `/events/${await addEvent({ space })}`] },
    'see a draft': { organizers: 200, member: 404, request: async (space) => ['GET', `/events/${await addEvent({ space, status: 'draft' })}`] },
    'see a closed event': { organizers: 200, member: 404, request: async (space) => ['GET', `/events/${await addEvent({ space, status: 'closed' })}`] },
    'see a cancelled event': { organizers: 200, member: 404, request: async (space) => ['GET', `/events/${await addEvent({ space, status: 'cancelled' })}`] },
    'see an open event whose day passed': { organizers: 200, member: 404, request: async (space) => ['GET', `/events/${await addEvent({ space, day: inDays(-1) })}`] },
    "list the space's events": { organizers: 200, member: 200, request: async (space) => ['GET', `/spaces/${space}/events`] },
    'open the form for a new event': { organizers: 200, member: 403, request: async (space) => ['GET', `/spaces/${space}/new-event`] },
    'create an event': {
      organizers: 201,
      member: 403,
      request: async (space) => ['POST', `/spaces/${space}/events`, { ...NEW, from: { template: space === ADULTS ? ADULTS_OWN : FAMILIES_OWN } }],
    },
    'change an open event': { organizers: 200, member: 403, request: async (space) => ['PATCH', `/events/${await addEvent({ space })}`, NEW] },
    'change a draft': { organizers: 200, member: 404, request: async (space) => ['PATCH', `/events/${await addEvent({ space, status: 'draft' })}`, NEW] },
    'publish a draft': {
      organizers: 200,
      member: 404,
      request: async (space) => ['PUT', `/events/${await addEvent({ space, status: 'draft' })}/status`, { status: 'open' }],
    },
    'cancel an event': { organizers: 200, member: 403, request: async (space) => ['PUT', `/events/${await addEvent({ space })}/status`, { status: 'cancelled' }] },
  };

  it.each(Object.entries(ACTIONS))('%s', async (_, { organizers, member, request }) => {
    const people = { 'system admin': [gal, ADULTS], 'community admin': [dana, ADULTS], 'space admin': [noa, ADULTS], member: [yossi, ADULTS], outsider: [noa, FAMILIES] } as const;
    const answers: Record<string, number> = {};
    for (const [role, [cookie, space]] of Object.entries(people)) {
      const [method, path, body] = await request(space);
      answers[role] = (await send(method, path, cookie, body))[0];
    }
    expect(answers).toEqual({ 'system admin': organizers, 'community admin': organizers, 'space admin': organizers, member, outsider: 404 });
  });

  it('answers for an event someone may not see as if it did not exist', async () => {
    const theirs = await addEvent({ space: FAMILIES });
    for (const [method, path, body] of [
      ['GET', ''],
      ['PATCH', '', NEW],
      ['PUT', '/status', { status: 'closed' }],
    ] as const) {
      for (const id of [theirs, 999, 'abc']) {
        expect([method, id, await send(method, `/events/${id}${path}`, noa, body)]).toEqual([method, id, NOT_FOUND]);
      }
    }
    expect(await stored(theirs)).toMatchObject({ status: 'open', updated_by: DANA });
  });
});

describe('lists of events', () => {
  it("have what is coming up in all of a person's spaces, soonest first", async () => {
    const later = await addEvent({ day: inDays(9) });
    const evening = await addEvent({ space: FAMILIES, day: inDays(3), time: '19:00' });
    const noon = await addEvent({ day: inDays(3), time: '12:00' });
    const today = await addEvent({ day: inDays(0) });
    const draft = await addEvent({ day: inDays(1), status: 'draft' });
    await addEvent({ day: inDays(-1) });
    await addEvent({ status: 'cancelled' });

    expect(await idsAt('/events', dana)).toEqual([today, draft, noon, evening, later]);
    // Yossi is a member of the adults', so doesn't see its draft, and the families' admin.
    expect(await idsAt('/events', yossi)).toEqual([today, noon, evening, later]);
    expect(await idsAt('/events', noa)).toEqual([today, draft, noon, later]);
  });

  it('keep past events apart, latest first: over, or from the day after', async () => {
    const lastWeek = await addEvent({ day: inDays(-7), status: 'closed' });
    const yesterday = await addEvent({ day: inDays(-1) });
    const cancelled = await addEvent({ day: inDays(5), status: 'cancelled' });
    await addEvent({ day: inDays(0) });

    expect(await idsAt('/events/past', noa)).toEqual([cancelled, yesterday, lastWeek]);
    expect(await idsAt('/events/past', yossi)).toEqual([]);
    // Moving it to a later day brings it back.
    await send('PATCH', `/events/${yesterday}`, noa, { ...NEW, day: inDays(2) });
    expect(await idsAt('/events/past', noa)).toEqual([cancelled, lastWeek]);
    expect(await idsAt('/events', yossi)).toContain(yesterday);
  });

  it('show a space only its own events, in two lists', async () => {
    const [open, over] = [await addEvent(), await addEvent({ status: 'closed' })];
    await addEvent({ space: FAMILIES });
    const lists = (await send('GET', `/spaces/${ADULTS}/events`, dana))[1] as { upcoming: SpaceEvent[]; past: SpaceEvent[] };
    expect([lists.upcoming.map((e) => e.id), lists.past.map((e) => e.id)]).toEqual([[open], [over]]);
  });
});

describe('creating an event', () => {
  it('makes a draft with what the form says', async () => {
    const typed = { ...NEW, time: '18:30', registerBy: inDays(5), settings: { ...SETTINGS, title: ' Summer  BBQ ', about: 'Bring chairs' } };
    const event = await eventFrom('POST', `/spaces/${ADULTS}/events`, noa, typed);
    expect(event).toEqual({
      id: event.id,
      space: { id: ADULTS, name: 'על האש מבוגרים' },
      type: 'shared_bbq',
      status: 'draft',
      day: inDays(7),
      time: '18:30',
      registerBy: inDays(5),
      settings: { ...SETTINGS, title: 'Summer BBQ', about: 'Bring chairs' },
      isPast: false,
      canManage: true,
    });
    expect(await stored(event.id)).toMatchObject({ from_template_id: ADULTS_OWN, from_event_id: null, created_by: NOA, updated_by: NOA });
  });

  it('can start from an earlier event of the space, and takes its type', async () => {
    const earlier = await addEvent({ status: 'closed', day: inDays(-30) });
    const event = await eventFrom('POST', `/spaces/${ADULTS}/events`, noa, { ...NEW, from: { event: earlier } });
    expect(event.type).toBe('shared_bbq');
    expect(await stored(event.id)).toMatchObject({ from_event_id: earlier, from_template_id: null });
  });

  it('copies a common template into the space, and starts from the copy', async () => {
    const settings = { ...SETTINGS, extras: { grills: 5 } };
    const event = await eventFrom('POST', `/spaces/${ADULTS}/events`, noa, { ...NEW, from: { template: COMMON }, settings });
    expect(event).toMatchObject({ type: 'byo_bbq', settings });
    const copy = await env.DB.prepare('SELECT * FROM events_templates WHERE id = ?')
      .bind((await stored(event.id)).from_template_id)
      .first();
    // The template's own settings, not the ones typed for this event.
    expect(copy).toMatchObject({ space_id: ADULTS, origin_id: COMMON, name: 'Common', created_by: NOA });
    expect(JSON.parse(copy!.settings as string)).toMatchObject({ extras: { grills: 3 } });
  });

  it("refuses to start from what isn't the space's", async () => {
    const theirs = await addEvent({ space: FAMILIES });
    for (const from of [{ template: FAMILIES_OWN }, { template: HIDDEN }, { template: 999 }, { event: theirs }, { event: 999 }, {}, null, 'x']) {
      // Dana can see the other space too.
      expect([from, await send('POST', `/spaces/${ADULTS}/events`, dana, { ...NEW, from })]).toEqual([from, NOT_FOUND]);
    }
  });

  it('refuses dates and settings that make no sense, and saves nothing', async () => {
    const bad: [object, string][] = [
      [{ day: inDays(-1) }, 'invalid-day'],
      [{ day: '' }, 'invalid-day'],
      [{ day: '2099-02-30' }, 'invalid-day'],
      [{ day: `${inDays(7)}T00:00:00Z` }, 'invalid-day'],
      [{ time: '' }, 'invalid-time'],
      [{ time: '24:00' }, 'invalid-time'],
      [{ time: '6:30' }, 'invalid-time'],
      [{ registerBy: inDays(8) }, 'invalid-register-by'],
      [{ registerBy: 'soon' }, 'invalid-register-by'],
      [{ settings: { ...SETTINGS, title: '' } }, 'invalid-title'],
      [{ settings: { ...SETTINGS, price: null } }, 'invalid-price'],
      [{ settings: undefined }, 'invalid-settings'],
    ];
    for (const [change, error] of bad) {
      expect([change, await send('POST', `/spaces/${ADULTS}/events`, noa, { ...NEW, ...change })]).toEqual([change, [400, { error }]]);
    }
    expect(await idsAt('/events', dana)).toEqual([]);
  });

  it('offers the last event that was not cancelled, and the templates in use', async () => {
    const choices = async () => (await send('GET', `/spaces/${ADULTS}/new-event`, noa))[1] as { lastEvent: SpaceEvent | null; templates: { id: number }[]; common: { id: number }[] };
    const first = await choices();
    // The hidden common template is left out.
    expect([first.lastEvent, first.templates.map((t) => t.id), first.common.map((t) => t.id)]).toEqual([null, [ADULTS_OWN], [COMMON]]);

    await addEvent({ day: inDays(-60), status: 'closed' });
    const last = await addEvent({ day: inDays(-30), status: 'closed' });
    await addEvent({ day: inDays(-10), status: 'cancelled' });
    await addEvent({ day: inDays(-5), space: FAMILIES });
    await send('POST', `/spaces/${ADULTS}/templates`, noa, { from: COMMON });
    const later = await choices();
    // The common template now has a copy among the space's own.
    expect([later.lastEvent?.id, later.templates.length, later.common]).toEqual([last, 2, []]);
  });
});

describe('changing an event', () => {
  it('saves the dates and settings, and who changed them', async () => {
    const id = await addEvent();
    const changes = { day: inDays(-2), time: '20:00', registerBy: inDays(-3), settings: { ...SETTINGS, title: 'Moved', price: { kind: 'free' } } };
    // Unlike a new event, it can be given a day that has passed, to correct what was written down.
    expect(await eventFrom('PATCH', `/events/${id}`, noa, changes)).toMatchObject({ ...changes, isPast: true, status: 'open' });
    expect(await stored(id)).toMatchObject({ created_by: DANA, updated_by: NOA });
    expect(await send('PATCH', `/events/${id}`, noa, { ...changes, time: 'noon' })).toEqual([400, { error: 'invalid-time' }]);
  });

  it('is refused once the event is closed or cancelled', async () => {
    for (const status of ['closed', 'cancelled'] as const) {
      const id = await addEvent({ status });
      expect([status, await send('PATCH', `/events/${id}`, noa, NEW)]).toEqual([status, [409, { error: 'event-over' }]]);
    }
  });

  it('goes only from a status to those that can follow it', async () => {
    const statuses = Object.keys(STATUS_CHANGES) as EventStatus[];
    const allowed: string[] = [];
    for (const from of statuses) {
      for (const to of [...statuses, 'deleted', null]) {
        const id = await addEvent({ status: from });
        const [status, body] = await send('PUT', `/events/${id}/status`, noa, { status: to });
        if (status === 200) allowed.push(`${from} → ${to}`);
        else expect([status, body]).toEqual([409, { error: 'invalid-status' }]);
        expect((await stored(id)).status).toBe(status === 200 ? to : from);
      }
    }
    expect(allowed).toEqual([
      'draft → open',
      'draft → cancelled',
      'open → draft',
      'open → closed',
      'open → cancelled',
      'closed → open',
      'cancelled → open',
    ]);
  });
});

it('remembers who made each space and template', async () => {
  await send('POST', '/spaces', dana, { name: 'New' });
  await send('POST', '/templates', gal, { type: 'shared_bbq', name: 'New', settings: SETTINGS });
  await send('POST', `/spaces/${ADULTS}/templates`, noa, { from: COMMON });
  const maker = async (table: string) => (await env.DB.prepare(`SELECT created_by FROM ${table} WHERE created_by IS NOT NULL ORDER BY id`).all()).results;
  expect(await maker('events_spaces')).toEqual([{ created_by: DANA }]);
  expect(await maker('events_templates')).toEqual([{ created_by: GAL }, { created_by: NOA }]);
});
