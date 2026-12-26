import { newSessionToken, SESSION_COOKIE } from '@merhavia/auth';
import { beforeEach, describe, expect, it } from 'vitest';
import { call, cookieFor, DANA, DISABLED, GAL, resetDatabase, RINA, YOSSI } from './helpers';

// The Events app trusts the hub's session cookie, checked in the shared database (packages/auth).
// Sessions are made here the way the hub makes them: a random token, its SHA-256 stored.

beforeEach(resetDatabase);

const get = (path: string, cookie?: string) => call('GET', path, { cookie });

describe('GET /events/api/me', () => {
  it('answers with the person, and what they may do everywhere', async () => {
    const me = async (id: number) => {
      const res = await get('/me', await cookieFor(id));
      return [res.status, await res.json()];
    };
    expect(await me(YOSSI)).toEqual([200, { id: YOSSI, displayName: 'יוסי כהן', isSystemAdmin: false, isCommunityAdmin: false }]);
    expect(await me(DANA)).toEqual([200, { id: DANA, displayName: 'דנה לוי', isSystemAdmin: false, isCommunityAdmin: true }]);
    // Without having been given access to Events.
    expect(await me(GAL)).toEqual([200, { id: GAL, displayName: 'גל', isSystemAdmin: true, isCommunityAdmin: true }]);
  });

  it('refuses people signed in without Events access, and says who they are', async () => {
    const res = await get('/me', await cookieFor(RINA));
    expect([res.status, await res.json()]).toEqual([403, { error: 'no-access', displayName: 'רינה כץ' }]);
  });

  it('treats a missing, unknown, expired or disabled session as signed out', async () => {
    const cases = [
      undefined,
      'other=1',
      `${SESSION_COOKIE}=not-a-token`,
      `${SESSION_COOKIE}=${newSessionToken()}`,
      await cookieFor(YOSSI, '2026-01-01T00:00:00Z'),
      await cookieFor(DISABLED),
    ];
    for (const cookie of cases) {
      const res = await get('/me', cookie);
      expect([cookie, res.status, await res.json()]).toEqual([cookie, 401, { error: 'signed-out' }]);
    }
  });
});

describe('the guard', () => {
  it('covers every API route but the health check', async () => {
    expect((await get('/health')).status).toBe(200);
    // A route that doesn't exist is still refused first, so no future route can slip past.
    expect((await get('/no-such-route')).status).toBe(401);
    expect((await get('/no-such-route', await cookieFor(RINA))).status).toBe(403);
    expect((await get('/no-such-route', await cookieFor(YOSSI))).status).toBe(404);
  });

  it('refuses writes that are not JSON, so other sites cannot post forms here', async () => {
    const cookie = await cookieFor(DANA);
    // Again on routes that don't exist: the guard refuses them, not each route.
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const res = await call(method, '/events', { cookie });
      expect([method, res.status, await res.json()]).toEqual([method, 400, { error: 'invalid-request' }]);
      expect([method, (await call(method, '/events', { cookie, body: {} })).status]).toEqual([method, 404]);
    }
  });
});
