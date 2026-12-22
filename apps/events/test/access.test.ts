import { hashToken, newSessionToken, SESSION_COOKIE } from '@merhavia/auth';
import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';

// The Events app trusts the hub's session cookie, checked in the shared database (packages/auth).
// Sessions are made here the way the hub makes them: a random token, its SHA-256 stored.

const DANA = 1; // Events admin
const YOSSI = 2; // Events member
const RINA = 3; // signed up, but no Events access
const DISABLED = 4; // Events member whose account was disabled

beforeEach(async () => {
  await env.DB.batch(
    ['hub_one_time_links', 'hub_sessions', 'hub_login_codes', 'hub_app_memberships', 'hub_users'].map((t) =>
      env.DB.prepare(`DELETE FROM ${t}`),
    ),
  );
  const user = env.DB.prepare("INSERT INTO hub_users (id, display_name, phone, email, status) VALUES (?, ?, ?, ?, ?)");
  const member = env.DB.prepare('INSERT INTO hub_app_memberships (user_id, app, role) VALUES (?, ?, ?)');
  await env.DB.batch([
    user.bind(DANA, 'דנה לוי', '+972501111111', 'dana@example.com', 'active'),
    user.bind(YOSSI, 'יוסי כהן', '+972502222222', 'yossi@example.com', 'active'),
    user.bind(RINA, 'רינה כץ', '+972503333333', 'rina@example.com', 'active'),
    user.bind(DISABLED, 'אבי', '+972504444444', 'avi@example.com', 'disabled'),
    member.bind(DANA, 'events', 'admin'),
    member.bind(DANA, 'hub', 'admin'),
    member.bind(YOSSI, 'events', 'member'),
    member.bind(RINA, 'hub', 'admin'), // a hub admin is not automatically in the Events app
    member.bind(DISABLED, 'events', 'member'),
  ]);
});

/** A Cookie header for a new session of this person, ending at `expiresAt`. */
async function cookieFor(userId: number, expiresAt = '2099-01-01T00:00:00Z'): Promise<string> {
  const token = newSessionToken();
  await env.DB.prepare('INSERT INTO hub_sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await hashToken(token), userId, '2026-12-21T10:00:00Z', expiresAt)
    .run();
  return `${SESSION_COOKIE}=${token}`;
}

function get(path: string, cookie?: string) {
  return exports.default.fetch(`https://hub.test/events/api${path}`, { headers: cookie ? { cookie } : {} });
}

describe('GET /events/api/me', () => {
  it("answers with the person and their Events role", async () => {
    const admin = await get('/me', await cookieFor(DANA));
    expect([admin.status, await admin.json()]).toEqual([200, { user: { id: DANA, displayName: 'דנה לוי' }, role: 'admin' }]);
    const member = await get('/me', await cookieFor(YOSSI));
    expect(await member.json()).toEqual({ user: { id: YOSSI, displayName: 'יוסי כהן' }, role: 'member' });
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
    expect((await get('/events')).status).toBe(401);
    expect((await get('/events', await cookieFor(RINA))).status).toBe(403);
    expect((await get('/events', await cookieFor(YOSSI))).status).toBe(404);
  });
});
