import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { call, cookieFor, DANA, DISABLED, INVITED, NOA, resetDatabase, RINA, YOSSI } from './helpers';

// Two spaces. Noa is the admin of the first, where Yossi is a member; Yossi is the admin of the
// second, where Noa isn't on the guest list. Dana is a community admin and in neither.
const ADULTS = 1;
const FAMILIES = 2;

let dana: string;
let noa: string;
let yossi: string;

beforeEach(async () => {
  await resetDatabase();
  const space = env.DB.prepare('INSERT INTO events_spaces (id, name) VALUES (?, ?)');
  const member = env.DB.prepare('INSERT INTO events_space_members (space_id, user_id, role) VALUES (?, ?, ?)');
  await env.DB.batch([
    space.bind(ADULTS, 'על האש מבוגרים'),
    space.bind(FAMILIES, 'יום העצמאות'),
    member.bind(ADULTS, NOA, 'admin'),
    member.bind(ADULTS, YOSSI, 'member'),
    member.bind(FAMILIES, YOSSI, 'admin'),
  ]);
  dana = await cookieFor(DANA);
  noa = await cookieFor(NOA);
  yossi = await cookieFor(YOSSI);
});

async function send(method: string, path: string, cookie: string, body?: unknown): Promise<[number, unknown]> {
  const res = await call(method, path, { cookie, body });
  return [res.status, await res.json()];
}

/** Every row of a space's guest list, straight from the database. */
async function guestList(spaceId: number): Promise<Record<number, string>> {
  const { results } = await env.DB.prepare('SELECT user_id, role FROM events_space_members WHERE space_id = ?')
    .bind(spaceId)
    .all<{ user_id: number; role: string }>();
  return Object.fromEntries(results.map((r) => [r.user_id, r.role]));
}

const NOT_FOUND = [404, { error: 'not-found' }];
const FORBIDDEN = [403, { error: 'forbidden' }];

describe('seeing spaces', () => {
  it('shows community admins every space, and others only their own', async () => {
    expect(await send('GET', '/spaces', dana)).toEqual([
      200,
      {
        spaces: [
          { id: ADULTS, name: 'על האש מבוגרים', canManage: true, guests: 2 },
          { id: FAMILIES, name: 'יום העצמאות', canManage: true, guests: 1 },
        ],
      },
    ]);
    // Yossi is a member of the first, so how many guests it has is left out.
    expect(await send('GET', '/spaces', yossi)).toEqual([
      200,
      {
        spaces: [
          { id: ADULTS, name: 'על האש מבוגרים', canManage: false },
          { id: FAMILIES, name: 'יום העצמאות', canManage: true, guests: 1 },
        ],
      },
    ]);
    expect(await send('GET', '/spaces', noa)).toEqual([
      200,
      { spaces: [{ id: ADULTS, name: 'על האש מבוגרים', canManage: true, guests: 2 }] },
    ]);
  });

  it("answers for a space that isn't theirs as if it didn't exist", async () => {
    const requests: [string, string, unknown?][] = [
      ['GET', ''],
      ['PATCH', '', { name: 'x' }],
      ['GET', '/people'],
      ['PUT', `/people/${NOA}`, { role: 'member' }],
    ];
    for (const [method, path, body] of requests) {
      const theirs = await send(method, `/spaces/${FAMILIES}${path}`, noa, body);
      const missing = await send(method, `/spaces/999${path}`, noa, body);
      expect([method, path, theirs, missing]).toEqual([method, path, NOT_FOUND, NOT_FOUND]);
    }
    expect(await guestList(FAMILIES)).toEqual({ [YOSSI]: 'admin' });
  });

  it('answers not-found for an id that is not a number', async () => {
    for (const id of ['0', '-1', '1.5', 'abc', '1e3', '99999999999']) {
      expect([id, await send('GET', `/spaces/${id}`, dana)]).toEqual([id, NOT_FOUND]);
    }
  });
});

describe('creating and renaming spaces', () => {
  it('is for community admins only', async () => {
    expect(await send('POST', '/spaces', dana, { name: '  מסיבת   פרידה ' })).toEqual([
      201,
      { space: { id: 3, name: 'מסיבת פרידה', canManage: true, guests: 0 } },
    ]);
    expect(await send('PATCH', `/spaces/${ADULTS}`, dana, { name: 'מבוגרים' })).toEqual([
      200,
      { space: { id: ADULTS, name: 'מבוגרים', canManage: true, guests: 2 } },
    ]);

    // Not for a space admin, even in their own space, nor for a member.
    expect(await send('POST', '/spaces', noa, { name: 'x' })).toEqual(FORBIDDEN);
    expect(await send('PATCH', `/spaces/${ADULTS}`, noa, { name: 'x' })).toEqual(FORBIDDEN);
    expect(await send('PATCH', `/spaces/${ADULTS}`, yossi, { name: 'x' })).toEqual(FORBIDDEN);
    const { results } = await env.DB.prepare('SELECT name FROM events_spaces ORDER BY id').all();
    expect(results).toEqual([{ name: 'מבוגרים' }, { name: 'יום העצמאות' }, { name: 'מסיבת פרידה' }]);
  });

  it('refuses an empty or very long name', async () => {
    for (const name of [undefined, null, 7, '', '   ', 'x'.repeat(61)]) {
      expect([name, await send('POST', '/spaces', dana, { name })]).toEqual([name, [400, { error: 'invalid-name' }]]);
      expect([name, await send('PATCH', `/spaces/${ADULTS}`, dana, { name })]).toEqual([name, [400, { error: 'invalid-name' }]]);
    }
  });

  it('refuses a JSON body that is not an object', async () => {
    for (const [method, path] of [['POST', ''], ['PATCH', `/${ADULTS}`], ['PUT', `/${ADULTS}/people/${YOSSI}`]] as const) {
      expect(await send(method, `/spaces${path}`, dana, [])).toEqual([400, { error: 'invalid-request' }]);
    }
  });
});

describe('the guest list', () => {
  it('shows those who manage the space its guests, and who else could be added', async () => {
    const people = [
      { id: DANA, displayName: 'דנה לוי', phoneEnd: '1111', role: null, access: 'active' },
      { id: YOSSI, displayName: 'יוסי כהן', phoneEnd: '2222', role: 'member', access: 'active' },
      { id: NOA, displayName: 'נועה בר', phoneEnd: '5555', role: 'admin', access: 'active' },
      { id: INVITED, displayName: 'גיל', phoneEnd: '6666', role: null, access: 'invited' },
    ];
    expect(await send('GET', `/spaces/${ADULTS}/people`, noa)).toEqual([200, { people }]);
    expect(await send('GET', `/spaces/${ADULTS}/people`, dana)).toEqual([200, { people }]);
    // Not a member, who sees the space but not its guests.
    expect(await send('GET', `/spaces/${ADULTS}/people`, yossi)).toEqual(FORBIDDEN);
  });

  it('keeps guests who can no longer open the app, marked as such', async () => {
    const add = env.DB.prepare('INSERT INTO events_space_members (space_id, user_id) VALUES (?, ?)');
    await env.DB.batch([add.bind(ADULTS, RINA), add.bind(ADULTS, DISABLED)]);
    const [, body] = await send('GET', `/spaces/${ADULTS}/people`, noa);
    const { people } = body as { people: { id: number; role: string; access: string }[] };
    expect(people.filter((p) => p.access === 'none').map((p) => [p.id, p.role])).toEqual([
      [RINA, 'member'],
      [DISABLED, 'member'],
    ]);
    expect((await send('PUT', `/spaces/${ADULTS}/people/${RINA}`, noa, { role: null }))[0]).toBe(200);
    expect(await guestList(ADULTS)).toEqual({ [NOA]: 'admin', [YOSSI]: 'member', [DISABLED]: 'member' });
  });

  it('lets a space admin add and remove members', async () => {
    expect(await send('PUT', `/spaces/${ADULTS}/people/${INVITED}`, noa, { role: 'member' })).toEqual([
      200,
      { person: { id: INVITED, displayName: 'גיל', phoneEnd: '6666', role: 'member', access: 'invited' } },
    ]);
    expect(await send('PUT', `/spaces/${ADULTS}/people/${YOSSI}`, noa, { role: null })).toEqual([
      200,
      { person: { id: YOSSI, displayName: 'יוסי כהן', phoneEnd: '2222', role: null, access: 'active' } },
    ]);
    expect(await guestList(ADULTS)).toEqual({ [NOA]: 'admin', [INVITED]: 'member' });
    // Yossi's other space is untouched, and they can no longer see the first.
    expect(await guestList(FAMILIES)).toEqual({ [YOSSI]: 'admin' });
    expect(await send('GET', `/spaces/${ADULTS}`, yossi)).toEqual(NOT_FOUND);
  });

  it('lets only a community admin appoint, change or remove a space admin', async () => {
    const before = await guestList(ADULTS);
    expect(await send('PUT', `/spaces/${ADULTS}/people/${YOSSI}`, noa, { role: 'admin' })).toEqual(FORBIDDEN);
    expect(await send('PUT', `/spaces/${ADULTS}/people/${DANA}`, noa, { role: 'admin' })).toEqual(FORBIDDEN);
    expect(await send('PUT', `/spaces/${ADULTS}/people/${NOA}`, noa, { role: 'member' })).toEqual(FORBIDDEN);
    expect(await send('PUT', `/spaces/${ADULTS}/people/${NOA}`, noa, { role: null })).toEqual(FORBIDDEN);
    // A member can't make themselves an admin, or touch the list at all.
    expect(await send('PUT', `/spaces/${ADULTS}/people/${YOSSI}`, yossi, { role: 'admin' })).toEqual(FORBIDDEN);
    expect(await send('PUT', `/spaces/${ADULTS}/people/${INVITED}`, yossi, { role: 'member' })).toEqual(FORBIDDEN);
    expect(await guestList(ADULTS)).toEqual(before);

    expect((await send('PUT', `/spaces/${ADULTS}/people/${YOSSI}`, dana, { role: 'admin' }))[0]).toBe(200);
    expect((await send('PUT', `/spaces/${ADULTS}/people/${NOA}`, dana, { role: null }))[0]).toBe(200);
    expect(await guestList(ADULTS)).toEqual({ [YOSSI]: 'admin' });
    expect(await send('GET', `/spaces/${ADULTS}/people`, noa)).toEqual(NOT_FOUND);
  });

  it('refuses people without Events access, unknown people and unknown roles', async () => {
    for (const id of [RINA, DISABLED, 999]) {
      expect([id, await send('PUT', `/spaces/${ADULTS}/people/${id}`, dana, { role: 'member' })]).toEqual([id, NOT_FOUND]);
    }
    for (const role of [undefined, '', 'owner', 1, ['admin']]) {
      expect([role, await send('PUT', `/spaces/${ADULTS}/people/${YOSSI}`, dana, { role })]).toEqual([
        role,
        [400, { error: 'invalid-role' }],
      ]);
    }
    expect(await guestList(ADULTS)).toEqual({ [NOA]: 'admin', [YOSSI]: 'member' });
  });
});
