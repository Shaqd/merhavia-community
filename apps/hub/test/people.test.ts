import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { call, cookieFor, count, DANA, resetDatabase, RINA, YOSSI } from './helpers';

let admin: string; // Dana's cookie

beforeEach(async () => {
  await resetDatabase();
  admin = await cookieFor(DANA);
});

async function person(id: number) {
  const res = await call('GET', '/admin/people', { cookie: admin });
  const { people } = await res.json<{ people: { id: number }[] }>();
  return people.find((p) => p.id === id) as Record<string, unknown> | undefined;
}

describe('who can manage people', () => {
  const routes: [string, string, unknown?][] = [
    ['GET', '/admin/people'],
    ['POST', '/admin/people', { displayName: 'x', phone: '0524444444' }],
    ['PATCH', `/admin/people/${YOSSI}`, { displayName: 'x' }],
    ['POST', `/admin/people/${YOSSI}/link`, {}],
  ];

  it('only signed-in system admins', async () => {
    // An admin of another app is not a system admin.
    await env.DB.prepare("UPDATE hub_app_memberships SET role = 'admin' WHERE user_id = ? AND app = 'events'").bind(YOSSI).run();
    const eventsAdmin = await cookieFor(YOSSI);
    for (const [method, path, body] of routes) {
      const signedOut = await call(method, path, { body });
      expect([method, path, signedOut.status, await signedOut.json()]).toEqual([method, path, 401, { error: 'signed-out' }]);
      const notAdmin = await call(method, path, { body, cookie: eventsAdmin });
      expect([method, path, notAdmin.status, await notAdmin.json()]).toEqual([method, path, 403, { error: 'forbidden' }]);
    }
    expect(await count('SELECT COUNT(*) AS n FROM hub_users')).toBe(3);
    expect(await count('SELECT COUNT(*) AS n FROM hub_one_time_links')).toBe(0);
  });

  it('writes need a JSON body, so other sites cannot post forms here', async () => {
    const res = await call('POST', '/admin/people', { cookie: admin });
    expect([res.status, await res.json()]).toEqual([400, { error: 'invalid-request' }]);
    const link = await call('POST', `/admin/people/${YOSSI}/link`, { cookie: admin });
    expect(link.status).toBe(400);
  });
});

describe('listing people', () => {
  it('shows everyone with their status and app access', async () => {
    const res = await call('GET', '/admin/people', { cookie: admin });
    expect(res.status).toBe(200);
    const { people } = await res.json<{ people: unknown[] }>();
    expect(people).toEqual([
      expect.objectContaining({
        id: DANA,
        displayName: 'דנה לוי',
        phone: '+972501111111',
        email: 'dana@example.com',
        status: 'active',
        memberships: [
          { app: 'events', role: 'admin' },
          { app: 'hub', role: 'admin' },
        ],
      }),
      expect.objectContaining({ id: YOSSI, status: 'active', memberships: [{ app: 'events', role: 'member' }] }),
      expect.objectContaining({ id: RINA, email: null, status: 'invited', memberships: [] }),
    ]);
  });
});

describe('adding a person', () => {
  it('adds them as invited, with app access and an invite link', async () => {
    const res = await call('POST', '/admin/people', {
      cookie: admin,
      body: { displayName: '  נועה   בר ', phone: '052-444-4444', roles: { events: 'member', hub: null } },
    });

    expect(res.status).toBe(201);
    const { person: added, link } = await res.json<{ person: { id: number }; link: { token: string } }>();
    expect(added).toEqual({
      id: expect.any(Number),
      displayName: 'נועה בר',
      phone: '+972524444444',
      email: null,
      status: 'invited',
      createdAt: expect.any(String),
      memberships: [{ app: 'events', role: 'member' }],
    });
    expect(link).toEqual({ purpose: 'invite', token: expect.stringMatching(/^[\w-]{43}$/), expiresAt: '2026-12-28T10:00:00Z' });

    const check = await call('POST', '/links/check', { body: { token: link.token } });
    expect(await check.json()).toEqual({ purpose: 'invite', displayName: 'נועה בר' });
    // Only the token's hash is stored.
    expect(await count('SELECT COUNT(*) AS n FROM hub_one_time_links WHERE token_hash = ?', link.token)).toBe(0);
    expect(await count('SELECT COUNT(*) AS n FROM hub_one_time_links WHERE created_by = ?', DANA)).toBe(1);
  });

  it('rejects bad input and adds nothing', async () => {
    const good = { displayName: 'נועה בר', phone: '0524444444' };
    const cases: [unknown, number, string][] = [
      [{ phone: good.phone }, 400, 'invalid-name'],
      [{ ...good, displayName: '   ' }, 400, 'invalid-name'],
      [{ ...good, displayName: 7 }, 400, 'invalid-name'],
      [{ displayName: good.displayName }, 400, 'invalid-phone'],
      [{ ...good, phone: '123' }, 400, 'invalid-phone'],
      [{ ...good, phone: '050-123-456' }, 400, 'invalid-phone'],
      [{ ...good, roles: { football: 'member' } }, 400, 'invalid-role'],
      [{ ...good, roles: { hub: 'member' } }, 400, 'invalid-role'],
      [{ ...good, roles: { events: 'owner' } }, 400, 'invalid-role'],
      [{ ...good, roles: { toString: 'admin' } }, 400, 'invalid-role'],
      [{ ...good, roles: 'admin' }, 400, 'invalid-role'],
      [{ ...good, roles: ['events'] }, 400, 'invalid-role'],
      [{ ...good, disabled: true }, 400, 'invalid-request'],
      [{ ...good, phone: '+972 50 222 2222' }, 409, 'phone-taken'], // Yossi's number, typed differently
    ];
    for (const [body, status, error] of cases) {
      const res = await call('POST', '/admin/people', { cookie: admin, body });
      expect([body, res.status, await res.json()]).toEqual([body, status, { error }]);
    }
    expect(await count('SELECT COUNT(*) AS n FROM hub_users')).toBe(3);
    expect(await count('SELECT COUNT(*) AS n FROM hub_one_time_links')).toBe(0);
  });
});

describe('editing a person', () => {
  it('changes name, phone and app access together', async () => {
    const res = await call('PATCH', `/admin/people/${YOSSI}`, {
      cookie: admin,
      body: { displayName: 'יוסי כהן-לוי', phone: '0529999999', roles: { events: 'admin', hub: 'admin' } },
    });
    expect(res.status).toBe(200);
    expect((await res.json<{ person: unknown }>()).person).toMatchObject({
      displayName: 'יוסי כהן-לוי',
      phone: '+972529999999',
      memberships: [
        { app: 'events', role: 'admin' },
        { app: 'hub', role: 'admin' },
      ],
    });

    const removed = await call('PATCH', `/admin/people/${YOSSI}`, { cookie: admin, body: { roles: { events: null } } });
    expect((await removed.json<{ person: unknown }>()).person).toMatchObject({ memberships: [{ app: 'hub', role: 'admin' }] });
  });

  it('applies nothing when any part fails', async () => {
    const res = await call('PATCH', `/admin/people/${YOSSI}`, {
      cookie: admin,
      body: { displayName: 'שם חדש', roles: { events: 'admin' }, phone: '050-111-1111' }, // Dana's number
    });
    expect([res.status, await res.json()]).toEqual([409, { error: 'phone-taken' }]);
    expect(await person(YOSSI)).toMatchObject({ displayName: 'יוסי כהן', memberships: [{ app: 'events', role: 'member' }] });

    const bad = await call('PATCH', `/admin/people/${YOSSI}`, { cookie: admin, body: { displayName: 'שם חדש', disabled: 'yes' } });
    expect([bad.status, await bad.json()]).toEqual([400, { error: 'invalid-request' }]);
    expect(await person(YOSSI)).toMatchObject({ displayName: 'יוסי כהן', status: 'active' });
  });

  it('disabling signs the person out everywhere; enabling restores their status', async () => {
    const yossi = await cookieFor(YOSSI);
    expect((await call('GET', '/session', { cookie: yossi })).status).toBe(200);

    const off = await call('PATCH', `/admin/people/${YOSSI}`, { cookie: admin, body: { disabled: true } });
    expect((await off.json<{ person: unknown }>()).person).toMatchObject({ status: 'disabled' });
    expect((await call('GET', '/session', { cookie: yossi })).status).toBe(401);
    expect(await count('SELECT COUNT(*) AS n FROM hub_sessions WHERE user_id = ?', YOSSI)).toBe(0);
    const code = await call('POST', '/sign-in/code', { body: { phone: '0502222222' } });
    expect(await code.json()).toEqual({ error: 'not-active' });

    const on = await call('PATCH', `/admin/people/${YOSSI}`, { cookie: admin, body: { disabled: false } });
    expect((await on.json<{ person: unknown }>()).person).toMatchObject({ status: 'active' });

    // Rina never confirmed an email, so she goes back to invited.
    await call('PATCH', `/admin/people/${RINA}`, { cookie: admin, body: { disabled: true } });
    const rina = await call('PATCH', `/admin/people/${RINA}`, { cookie: admin, body: { disabled: false } });
    expect((await rina.json<{ person: unknown }>()).person).toMatchObject({ status: 'invited' });
  });

  it("admins can't disable themselves or drop their own system admin role", async () => {
    for (const body of [{ disabled: true }, { roles: { hub: null } }, { displayName: 'דנה', roles: { hub: null } }]) {
      const res = await call('PATCH', `/admin/people/${DANA}`, { cookie: admin, body });
      expect([body, res.status, await res.json()]).toEqual([body, 403, { error: 'not-yourself' }]);
    }
    expect(await person(DANA)).toMatchObject({ displayName: 'דנה לוי', status: 'active' });

    // Everything else about themselves is fine.
    const ok = await call('PATCH', `/admin/people/${DANA}`, { cookie: admin, body: { displayName: 'דנה ל', roles: { events: 'member' } } });
    expect(ok.status).toBe(200);

    // Another admin may demote them.
    await call('PATCH', `/admin/people/${YOSSI}`, { cookie: admin, body: { roles: { hub: 'admin' } } });
    const demoted = await call('PATCH', `/admin/people/${DANA}`, { cookie: await cookieFor(YOSSI), body: { roles: { hub: null } } });
    expect(demoted.status).toBe(200);
    expect((await call('GET', '/admin/people', { cookie: admin })).status).toBe(403);
  });

  it('answers 404 for people who are not there', async () => {
    for (const path of ['/admin/people/999', '/admin/people/abc', '/admin/people/0', '/admin/people/1e3']) {
      const res = await call('PATCH', path, { cookie: admin, body: { displayName: 'x' } });
      expect([path, res.status]).toEqual([path, 404]);
    }
    const link = await call('POST', '/admin/people/999/link', { cookie: admin, body: {} });
    expect([link.status, await link.json()]).toEqual([404, { error: 'not-found' }]);
  });
});

describe('making a one-time link', () => {
  it('makes an invite while invited, a sign-in link while active, and none while disabled', async () => {
    const invite = await call('POST', `/admin/people/${RINA}/link`, { cookie: admin, body: {} });
    expect(invite.status).toBe(201);
    expect((await invite.json<{ link: unknown }>()).link).toMatchObject({ purpose: 'invite', expiresAt: '2026-12-28T10:00:00Z' });

    const signIn = await call('POST', `/admin/people/${YOSSI}/link`, { cookie: admin, body: {} });
    expect((await signIn.json<{ link: unknown }>()).link).toMatchObject({ purpose: 'sign_in', expiresAt: '2026-12-22T10:00:00Z' });

    await call('PATCH', `/admin/people/${YOSSI}`, { cookie: admin, body: { disabled: true } });
    const disabled = await call('POST', `/admin/people/${YOSSI}/link`, { cookie: admin, body: {} });
    expect([disabled.status, await disabled.json()]).toEqual([409, { error: 'disabled' }]);
  });
});
