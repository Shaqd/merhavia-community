import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import type { EventDetails, SpaceEvent } from '../src/shared/events';
import {
  addEvent,
  addRegistration,
  ADULTS,
  addSpaces,
  call,
  cookieFor,
  DANA,
  FAMILIES,
  FORBIDDEN,
  GAL,
  inDays,
  INVITED,
  NOA,
  NOT_FOUND,
  resetDatabase,
  RINA,
  send,
  YOSSI,
} from './helpers';

const FAMILY = { adults: 2, children: 3 };
const PER_PERSON = { kind: 'per_person', adult: 7_000, child: 3_000 } as const;
const CLOSED = [409, { error: 'registration-closed' }];

let gal: string;
let dana: string;
let noa: string;
let yossi: string;

// Noa is the admin of the adults' space and Yossi its member. Here Dana, a community admin, is a member of it too.
beforeEach(async () => {
  await resetDatabase();
  await addSpaces();
  await addToSpace(DANA);
  gal = await cookieFor(GAL);
  dana = await cookieFor(DANA);
  noa = await cookieFor(NOA);
  yossi = await cookieFor(YOSSI);
});

async function addToSpace(userId: number): Promise<void> {
  await env.DB.prepare("INSERT INTO events_space_members (space_id, user_id, role) VALUES (?, ?, 'member')").bind(ADULTS, userId).run();
}

async function leaveSpace(userId: number): Promise<void> {
  await env.DB.prepare('DELETE FROM events_space_members WHERE space_id = ? AND user_id = ?').bind(ADULTS, userId).run();
}

const register = (event: number, person: number, cookie: string, body: object = FAMILY) =>
  send('PUT', `/events/${event}/registrations/${person}`, cookie, body);
const cancel = (event: number, person: number, cookie: string) => send('DELETE', `/events/${event}/registrations/${person}`, cookie, {});

/** An answer that should be an event's page. */
async function details(request: Promise<[number, unknown]>): Promise<EventDetails> {
  const [status, answer] = await request;
  expect([status, answer]).toEqual([200, expect.objectContaining({ event: expect.anything() })]);
  return answer as EventDetails;
}

const see = (event: number, cookie: string) => details(send('GET', `/events/${event}`, cookie));

async function stored(event: number, person: number): Promise<Record<string, unknown> | null> {
  return env.DB.prepare('SELECT * FROM events_registrations WHERE event_id = ? AND user_id = ?').bind(event, person).first();
}

describe('registering', () => {
  it('saves how many are coming, the price, what they owe and who did it', async () => {
    const event = await addEvent({ settings: { price: PER_PERSON } });
    const { mine } = (await details(register(event, YOSSI, yossi))).event;
    expect(mine).toEqual({ ...FAMILY, price: PER_PERSON, owed: 23_000, isCancelled: false, addedBy: null });
    expect(await stored(event, YOSSI)).toMatchObject({ owed: 23_000, cancelled_at: null, created_by: YOSSI, updated_by: YOSSI });
  });

  it('needs at least one adult, and whole numbers that are not huge', async () => {
    const event = await addEvent();
    for (const body of [{}, { adults: 0, children: 2 }, { adults: 1 }, { adults: '2', children: 0 }, { adults: 1.5, children: 0 }, { adults: 1, children: -1 }, { adults: 31, children: 0 }, { adults: 1, children: 31 }]) {
      expect([body, await register(event, YOSSI, yossi, body)]).toEqual([body, [400, { error: 'invalid-people' }]]);
    }
    expect(await register(event, YOSSI, yossi, [])).toEqual([400, { error: 'invalid-request' }]);
    expect(await stored(event, YOSSI)).toBeNull();
  });

  it("keeps the first price, whatever happens to the event's price", async () => {
    const event = await addEvent({ settings: { price: PER_PERSON } });
    await register(event, YOSSI, yossi, { adults: 1, children: 0 });
    await env.DB.prepare("UPDATE events_events SET details = json_set(details, '$.price', json(?)) WHERE id = ?")
      .bind(JSON.stringify({ kind: 'per_person', adult: 9_000, child: 5_000 }), event)
      .run();
    // The new price changes nothing by itself, nor when they change their numbers or come back.
    expect((await see(event, yossi)).event.mine).toMatchObject({ price: PER_PERSON, owed: 7_000 });
    expect((await details(register(event, YOSSI, yossi))).event.mine).toMatchObject({ price: PER_PERSON, owed: 23_000 });
    await cancel(event, YOSSI, yossi);
    expect((await details(register(event, YOSSI, yossi))).event.mine).toMatchObject({ price: PER_PERSON, owed: 23_000 });
    // Whoever registers now pays the new one.
    expect((await details(register(event, DANA, dana))).event.mine).toMatchObject({ owed: 2 * 9_000 + 3 * 5_000 });
  });

  it('is cancelled and never deleted, and registering again reopens it', async () => {
    const event = await addEvent();
    await register(event, YOSSI, yossi);
    const { id } = (await stored(event, YOSSI))!;
    const answer = await details(cancel(event, YOSSI, yossi));
    expect([answer.event.mine, answer.coming]).toEqual([expect.objectContaining({ ...FAMILY, isCancelled: true }), []]);
    // Cancelling twice, or what isn't there, changes nothing.
    const cancelled = await stored(event, YOSSI);
    await details(cancel(event, YOSSI, noa));
    expect(await stored(event, YOSSI)).toEqual(cancelled);
    await details(cancel(event, DANA, dana));
    expect(await stored(event, DANA)).toBeNull();

    expect((await details(register(event, YOSSI, yossi, { adults: 1, children: 0 }))).event.mine).toMatchObject({ adults: 1, isCancelled: false });
    expect(await stored(event, YOSSI)).toMatchObject({ id, cancelled_at: null });
  });
});

describe('who can register whom', () => {
  // Each role registers and cancels for itself and for others, while registration is open and after its last day.
  const ROLES = {
    'system admin, not on the guest list': { self: GAL, cookie: () => gal, registers: { self: 409, other: 200, after: 200 } },
    'community admin on the guest list': { self: DANA, cookie: () => dana, registers: { self: 200, other: 200, after: 200 } },
    'space admin': { self: NOA, cookie: () => noa, registers: { self: 200, other: 200, after: 200 } },
    member: { self: YOSSI, cookie: () => yossi, registers: { self: 200, other: 403, after: 409 } },
  };

  it.each(Object.entries(ROLES))('%s', async (_, { self, cookie, registers }) => {
    const other = self === YOSSI ? NOA : YOSSI;
    for (const change of [register, cancel]) {
      const event = await addEvent();
      const ended = await addEvent({ registerBy: inDays(-1) });
      await addRegistration(event, other);
      const answers = {
        self: (await change(event, self, cookie()))[0],
        other: (await change(event, other, cookie()))[0],
        after: (await change(ended, self === GAL ? other : self, cookie()))[0],
      };
      expect(answers).toEqual(registers);
    }
  });

  it("refuses an outsider as if the event didn't exist, and leaves it as it was", async () => {
    const event = await addEvent({ space: FAMILIES });
    await addRegistration(event, YOSSI);
    const before = await stored(event, YOSSI);
    for (const person of [NOA, YOSSI]) {
      expect(await register(event, person, noa)).toEqual(NOT_FOUND);
      expect(await cancel(event, person, noa)).toEqual(NOT_FOUND);
    }
    expect(await register(999, YOSSI, yossi)).toEqual(NOT_FOUND);
    expect(await register(event, Number.NaN, yossi)).toEqual(NOT_FOUND);
    expect(await stored(event, YOSSI)).toEqual(before);
  });

  it('is for people on the guest list only, also those who never joined', async () => {
    const event = await addEvent();
    for (const person of [INVITED, RINA, 999]) {
      expect(await register(event, person, noa)).toEqual([409, { error: 'not-a-guest' }]);
    }
    await addToSpace(INVITED);
    const { people } = await details(register(event, INVITED, noa));
    expect(people?.find((p) => p.id === INVITED)).toMatchObject({ access: 'invited', registration: { ...FAMILY, addedBy: 'נועה בר' } });
    // It is theirs, and says who made it, also after they change it themself.
    await env.DB.prepare("UPDATE hub_users SET status = 'active', email = 'gil@example.com' WHERE id = ?").bind(INVITED).run();
    const gil = await cookieFor(INVITED);
    expect((await details(register(event, INVITED, gil, { adults: 1, children: 0 }))).event.mine).toMatchObject({ adults: 1, addedBy: 'נועה בר' });
    expect(await stored(event, INVITED)).toMatchObject({ created_by: NOA, updated_by: INVITED });
  });

  it('is open until the end of the last day, or of the event itself without one', async () => {
    const today = { registerBy: inDays(0) };
    for (const [event, open] of [
      [today, true],
      [{ registerBy: inDays(-1) }, false],
      [{ day: inDays(0) }, true],
      [{ day: inDays(0), registerBy: inDays(-1) }, false],
    ] as const) {
      const id = await addEvent(event);
      expect([event, (await see(id, yossi)).event.isRegistrationOpen]).toEqual([event, open]);
      expect([event, (await register(id, YOSSI, yossi))[0]]).toEqual([event, open ? 200 : 409]);
    }
  });

  it('is closed for members once the event is past, but its admins can still correct it', async () => {
    const event = await addEvent({ day: inDays(-1) });
    await addRegistration(event, YOSSI);
    expect([await register(event, YOSSI, yossi), await cancel(event, YOSSI, yossi)]).toEqual([CLOSED, CLOSED]);
    expect((await register(event, YOSSI, noa))[0]).toBe(200);
  });

  it('is over for everyone when the event is closed or cancelled, and not there yet in a draft', async () => {
    for (const [status, forNoa] of [['closed', 'event-over'], ['cancelled', 'event-over'], ['draft', 'registration-closed']] as const) {
      const event = await addEvent({ status });
      expect([status, await register(event, YOSSI, noa)]).toEqual([status, [409, { error: forNoa }]]);
      expect([status, await cancel(event, YOSSI, noa)]).toEqual([status, [409, { error: forNoa }]]);
      expect([status, await register(event, YOSSI, yossi)]).toEqual([status, NOT_FOUND]);
      expect(await stored(event, YOSSI)).toBeNull();
      if (status === 'draft') continue;
      await addRegistration(event, YOSSI);
      expect([status, await cancel(event, YOSSI, yossi)]).toEqual([status, CLOSED]);
    }
  });

  it('lets someone who left the space cancel, but not come back', async () => {
    const event = await addEvent();
    await register(event, YOSSI, yossi);
    await leaveSpace(YOSSI);
    expect((await register(event, YOSSI, yossi, { adults: 1, children: 0 }))[0]).toBe(200);
    expect((await cancel(event, YOSSI, yossi))[0]).toBe(200);
    expect(await register(event, YOSSI, yossi)).toEqual([409, { error: 'not-a-guest' }]);
  });
});

describe('what whoever registered sees', () => {
  it('is the event itself, whatever became of it or of their place in the space', async () => {
    const past = { day: inDays(-3) };
    for (const event of [{}, past, { ...past, status: 'closed' }, { status: 'cancelled' }] as const) {
      for (const cancelled of [false, true]) {
        const id = await addEvent(event);
        await addRegistration(id, YOSSI, { cancelled });
        await addToSpace(YOSSI).catch(() => undefined); // back, after the round before
        expect((await see(id, yossi)).event.canManage).toBe(false);
        await leaveSpace(YOSSI);
        expect((await see(id, yossi)).event).toMatchObject({ isGuest: false, mine: { isCancelled: cancelled } });
      }
    }
  });

  it('has their past events in it, and no one else’s', async () => {
    const mine = await addEvent({ day: inDays(-3), status: 'closed' });
    await addRegistration(mine, YOSSI);
    const other = await addEvent({ day: inDays(-4) });
    await addRegistration(other, DANA);
    const ids = async (path: string, key: 'events' | 'past') =>
      ((await send('GET', path, yossi))[1] as Record<typeof key, SpaceEvent[]>)[key].map((e) => e.id);
    expect(await ids('/events/past', 'events')).toEqual([mine]);
    expect(await ids(`/spaces/${ADULTS}/events`, 'past')).toEqual([mine]);
  });

  it('has their own registration in the lists, and never someone else’s', async () => {
    const event = await addEvent();
    await addRegistration(event, YOSSI, FAMILY);
    const mine = async (cookie: string) => ((await send('GET', '/events', cookie))[1] as { events: SpaceEvent[] }).events[0]?.mine;
    expect(await mine(yossi)).toMatchObject(FAMILY);
    expect(await mine(noa)).toBeNull();
  });
});

describe('who is coming', () => {
  it('has names and numbers for members, without phone numbers, money or who else is in the space', async () => {
    const event = await addEvent();
    await addRegistration(event, DANA, FAMILY);
    await addRegistration(event, NOA, { cancelled: true });
    const answer = await see(event, yossi);
    expect(answer.coming).toEqual([{ displayName: 'דנה לוי', ...FAMILY }]);
    expect(answer.organizers).toEqual(['נועה בר']);
    expect(Object.keys(answer).sort()).toEqual(['coming', 'event', 'organizers']);
  });

  it('is left out of the answer when an organizer hides it, also after each change', async () => {
    const event = await addEvent({ settings: { membersSee: { guests: false, money: true } } });
    await addRegistration(event, DANA);
    for (const answer of [await see(event, yossi), await details(register(event, YOSSI, yossi)), await details(cancel(event, YOSSI, yossi))]) {
      expect(Object.keys(answer).sort()).toEqual(['event', 'organizers']);
      expect(JSON.stringify(answer)).not.toContain('דנה');
    }
    // Its organizers still see everyone.
    expect((await see(event, noa)).people).toHaveLength(3);
  });

  it('is shown for events saved before there was a switch', async () => {
    const event = await addEvent();
    await env.DB.prepare("UPDATE events_events SET details = json_remove(details, '$.membersSee') WHERE id = ?").bind(event).run();
    const answer = await see(event, yossi);
    expect([answer.event.settings.membersSee, answer.coming]).toEqual([{ guests: true, money: false }, []]);
  });

  it('has the whole guest list for organizers, with the numbers of those still in the space', async () => {
    const event = await addEvent();
    await addRegistration(event, YOSSI, { ...FAMILY, by: NOA });
    const person = (id: number, displayName: string, digit: number) => ({ id, displayName, phone: `+97250${String(digit).repeat(7)}`, access: 'active', isGuest: true, registration: null });
    const registration = { ...FAMILY, price: { kind: 'fixed', amount: 20_000 }, owed: 20_000, isCancelled: false, addedBy: 'נועה בר' };
    const [first, second, third] = [person(DANA, 'דנה לוי', 1), { ...person(YOSSI, 'יוסי כהן', 2), registration }, person(NOA, 'נועה בר', 5)];
    for (const cookie of [noa, dana, gal]) {
      const answer = await see(event, cookie);
      expect([answer.people, answer.coming]).toEqual([[first, second, third], undefined]);
    }
    await leaveSpace(YOSSI);
    expect((await see(event, noa)).people).toEqual([first, { ...second, phone: null, isGuest: false }, third]);
  });

  it("is not told apart from an event that doesn't exist, for an outsider", async () => {
    const theirs = await addEvent({ space: FAMILIES });
    for (const id of [theirs, 999]) {
      expect(await send('GET', `/events/${id}`, noa)).toEqual(NOT_FOUND);
      expect(await send('GET', `/events/${id}/calendar`, noa)).toEqual(NOT_FOUND);
    }
  });
});

it('refuses members who try to register someone else, whoever that is', async () => {
  const event = await addEvent();
  for (const person of [NOA, RINA, 999]) {
    expect([await register(event, person, yossi), await cancel(event, person, yossi)]).toEqual([FORBIDDEN, FORBIDDEN]);
  }
});

describe('the calendar file', () => {
  const file = async (id: number) => {
    const res = await call('GET', `/events/${id}/calendar`, { cookie: yossi });
    return { type: res.headers.get('content-type'), lines: (await res.text()).split('\r\n') };
  };

  it('has the moment, the place and a link to the event', async () => {
    const id = await addEvent({ day: '2099-07-01', time: '18:30', settings: { title: 'BBQ, summer; 1', location: 'The park' } });
    const { type, lines } = await file(id);
    expect(type).toBe('text/calendar; charset=utf-8');
    expect(lines).toEqual(
      expect.arrayContaining([
        `UID:event-${id}@hub.test`,
        'DTSTART:20990701T153000Z',
        'DURATION:PT3H',
        'SUMMARY:BBQ\\, summer\\; 1',
        'LOCATION:The park',
        `URL:https://hub.test/events/${id}`,
      ]),
    );
    expect([lines[0], lines.at(-2), lines.at(-1)]).toEqual(['BEGIN:VCALENDAR', 'END:VCALENDAR', '']);
  });

  it('is for the whole day while there is no time', async () => {
    const { lines } = await file(await addEvent({ day: '2099-07-01', settings: { location: '' } }));
    expect(lines).toEqual(expect.arrayContaining(['DTSTART;VALUE=DATE:20990701', 'DURATION:P1D']));
    expect(lines.filter((line) => line.startsWith('LOCATION'))).toEqual([]);
  });
});
