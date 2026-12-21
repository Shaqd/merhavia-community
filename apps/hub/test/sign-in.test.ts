import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/worker/app';
import { NotConfiguredError } from '../src/worker/config';
import { MailUnavailableError, type Email } from '../src/worker/mail';

const START = new Date('2026-12-21T10:00:00Z');
let now = START;
let mailWorks = true;
const sent: Email[] = [];

const app = createApp({
  mailer: () => ({
    async send(email) {
      if (!mailWorks) throw new MailUnavailableError('down');
      sent.push(email);
    },
  }),
  authSecret: () => 'test-secret',
  now: () => now,
});

const HUB = 'https://hub.test';
const DANA = '050-111-1111'; // active, with a confirmed email
const YOSSI = '0502222222'; // invited: no email yet
const RINA = '+972503333333'; // disabled

function post(path: string, body: unknown, origin = HUB) {
  return app.request(
    `${origin}/api${path}`,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
    env,
  );
}

function getSession(cookie?: string) {
  return app.request(`${HUB}/api/session`, { headers: cookie ? { cookie } : {} }, env);
}

function lastCode(): string {
  return /\b(\d{6})\b/.exec(sent.at(-1)!.text)![1]!;
}

/** The `name=value` part of the response's Set-Cookie header. */
function cookieOf(res: Response): string {
  return res.headers.get('set-cookie')!.split(';')[0]!;
}

async function signIn(phone = DANA, origin = HUB): Promise<Response> {
  expect((await post('/sign-in/code', { phone }, origin)).status).toBe(200);
  return post('/sign-in/verify', { phone, code: lastCode() }, origin);
}

function minutesLater(minutes: number) {
  now = new Date(now.getTime() + minutes * 60_000);
}

beforeEach(async () => {
  now = START;
  mailWorks = true;
  sent.length = 0;
  await env.DB.batch(
    ['hub_one_time_links', 'hub_sessions', 'hub_login_codes', 'hub_app_memberships', 'hub_users'].map((t) => env.DB.prepare(`DELETE FROM ${t}`)),
  );
  const user = env.DB.prepare('INSERT INTO hub_users (id, display_name, phone, email, status) VALUES (?, ?, ?, ?, ?)');
  const member = env.DB.prepare('INSERT INTO hub_app_memberships (user_id, app, role) VALUES (?, ?, ?)');
  await env.DB.batch([
    user.bind(1, 'דנה לוי', '+972501111111', 'dana@example.com', 'active'),
    user.bind(2, 'יוסי כהן', '+972502222222', null, 'invited'),
    user.bind(3, 'רינה כץ', '+972503333333', 'rina@example.com', 'disabled'),
    member.bind(1, 'hub', 'admin'),
    member.bind(1, 'bbq', 'member'),
  ]);
});

describe('requesting a code', () => {
  it('emails a 6-digit code to the person and shows a masked address', async () => {
    const res = await post('/sign-in/code', { phone: DANA });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ maskedEmail: 'da•••@example.com' });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe('dana@example.com');
    expect(sent[0]!.subject).toContain(lastCode());
  });

  it('stores only an HMAC of the code', async () => {
    await post('/sign-in/code', { phone: DANA });

    const row = await env.DB.prepare('SELECT * FROM hub_login_codes').first<Record<string, unknown>>();
    expect(row!.code_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain(lastCode());
  });

  it('refuses unknown, invited, disabled and malformed numbers without sending anything', async () => {
    const cases: [unknown, number, string][] = [
      [{ phone: '050-999-9999' }, 404, 'unknown-phone'],
      [{ phone: YOSSI }, 403, 'not-active'],
      [{ phone: RINA }, 403, 'not-active'],
      [{ phone: 'not a number' }, 400, 'invalid-phone'],
      [{ phone: 501111111 }, 400, 'invalid-phone'],
    ];
    for (const [body, status, error] of cases) {
      const res = await post('/sign-in/code', body);
      expect([res.status, await res.json()]).toEqual([status, { error }]);
    }
    expect(sent).toHaveLength(0);
  });

  it('needs the JSON content type, which another site cannot send without permission', async () => {
    // text/plain is what a cross-site page may send freely, even with a JSON-shaped body.
    const res = await app.request(
      `${HUB}/api/sign-in/code`,
      { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ phone: DANA }) },
      env,
    );
    expect(res.status).toBe(400);
    expect(sent).toHaveLength(0);
  });

  it('allows 5 codes per person per hour', async () => {
    for (let i = 0; i < 5; i++) expect((await post('/sign-in/code', { phone: DANA })).status).toBe(200);

    const res = await post('/sign-in/code', { phone: DANA });
    expect([res.status, await res.json()]).toEqual([429, { error: 'too-many-codes' }]);

    minutesLater(61);
    expect((await post('/sign-in/code', { phone: DANA })).status).toBe(200);
  });

  it('stops everyone once 90 codes went out in a day', async () => {
    const insert = env.DB.prepare(
      `INSERT INTO hub_login_codes (user_id, purpose, email, code_hash, created_at, expires_at)
       VALUES (3, 'sign_in', 'rina@example.com', 'x', ?, ?)`,
    );
    const earlier = new Date(START.getTime() - 23 * 3_600_000).toISOString().slice(0, 19) + 'Z';
    await env.DB.batch(Array.from({ length: 90 }, () => insert.bind(earlier, earlier)));

    const res = await post('/sign-in/code', { phone: DANA });
    expect([res.status, await res.json()]).toEqual([429, { error: 'daily-limit' }]);
    expect(sent).toHaveLength(0);
  });

  it('kills the code if the email could not be sent', async () => {
    mailWorks = false;
    const res = await post('/sign-in/code', { phone: DANA });
    expect([res.status, await res.json()]).toEqual([503, { error: 'email-unavailable' }]);

    const row = await env.DB.prepare('SELECT used_at FROM hub_login_codes').first<{ used_at: string | null }>();
    expect(row!.used_at).not.toBeNull();
  });

  it('answers 503 when the AUTH_SECRET secret is missing', async () => {
    const unconfigured = createApp({
      mailer: () => ({ send: async () => {} }),
      authSecret: () => {
        throw new NotConfiguredError('no secret');
      },
      now: () => now,
    });
    const res = await unconfigured.request(
      `${HUB}/api/sign-in/code`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone: DANA }) },
      env,
    );
    expect([res.status, await res.json()]).toEqual([503, { error: 'not-configured' }]);
  });
});

describe('typing the code', () => {
  it('signs in with a year-long, HttpOnly session cookie and returns the person', async () => {
    const res = await signIn();

    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toMatch(
      /^merhavia_session=[A-Za-z0-9_-]{43}; Path=\/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax$/,
    );
    const person = {
      id: 1,
      displayName: 'דנה לוי',
      phone: '+972501111111',
      email: 'dana@example.com',
      memberships: [
        { app: 'bbq', role: 'member' },
        { app: 'hub', role: 'admin' },
      ],
    };
    expect(await res.json()).toEqual({ user: person });

    const session = await getSession(cookieOf(res));
    expect([session.status, await session.json()]).toEqual([200, { user: person }]);
  });

  it('stores only a hash of the session token', async () => {
    const token = cookieOf(await signIn()).split('=')[1]!;
    const row = await env.DB.prepare('SELECT token_hash FROM hub_sessions').first<{ token_hash: string }>();
    expect(row!.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row!.token_hash).not.toContain(token);
  });

  it('sets the cookie on the parent domain when the hub runs under it', async () => {
    const res = await signIn(DANA, 'https://merhavia-hub.dahan-eldad.workers.dev');
    expect(res.headers.get('set-cookie')).toMatch(/; Domain=dahan-eldad\.workers\.dev$/);
  });

  it('accepts the number typed differently the second time', async () => {
    await post('/sign-in/code', { phone: DANA });
    const res = await post('/sign-in/verify', { phone: '+972 50 111 1111', code: lastCode() });
    expect(res.status).toBe(200);
  });

  it('accepts each code only once', async () => {
    await signIn();
    const again = await post('/sign-in/verify', { phone: DANA, code: lastCode() });
    expect([again.status, await again.json()]).toEqual([400, { error: 'no-code' }]);
  });

  it('signs in only once when the same code arrives twice at the same moment', async () => {
    await post('/sign-in/code', { phone: DANA });
    const code = lastCode();

    const results = await Promise.all([1, 2, 3].map(() => post('/sign-in/verify', { phone: DANA, code })));
    expect(results.map((r) => r.status).sort()).toEqual([200, 400, 400]);
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM hub_sessions').first('n')).toBe(1);
  });

  it('allows 5 guesses, then not even the right code works', async () => {
    await post('/sign-in/code', { phone: DANA });
    const wrong = lastCode() === '000000' ? '111111' : '000000';

    for (const attemptsLeft of [4, 3, 2, 1]) {
      const res = await post('/sign-in/verify', { phone: DANA, code: wrong });
      expect([res.status, await res.json()]).toEqual([400, { error: 'wrong-code', attemptsLeft }]);
    }
    const fifth = await post('/sign-in/verify', { phone: DANA, code: wrong });
    expect([fifth.status, await fifth.json()]).toEqual([429, { error: 'too-many-attempts' }]);

    const right = await post('/sign-in/verify', { phone: DANA, code: lastCode() });
    expect([right.status, await right.json()]).toEqual([429, { error: 'too-many-attempts' }]);
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM hub_sessions').first('n')).toBe(0);
  });

  it('expires codes after 10 minutes', async () => {
    await post('/sign-in/code', { phone: DANA });
    minutesLater(10);
    const res = await post('/sign-in/verify', { phone: DANA, code: lastCode() });
    expect([res.status, await res.json()]).toEqual([400, { error: 'no-code' }]);
  });

  it('still accepts a code just before it expires', async () => {
    await post('/sign-in/code', { phone: DANA });
    minutesLater(9.9);
    expect((await post('/sign-in/verify', { phone: DANA, code: lastCode() })).status).toBe(200);
  });

  it('accepts only the newest code once a new one is sent', async () => {
    await post('/sign-in/code', { phone: DANA });
    const first = lastCode();
    await post('/sign-in/code', { phone: DANA });
    const second = lastCode();

    if (first !== second) {
      const old = await post('/sign-in/verify', { phone: DANA, code: first });
      expect((await old.json()) as object).toMatchObject({ error: 'wrong-code' });
    }
    expect((await post('/sign-in/verify', { phone: DANA, code: second })).status).toBe(200);
  });

  it('rejects malformed codes without counting a guess', async () => {
    await post('/sign-in/code', { phone: DANA });
    for (const code of ['12345', '1234567', 'abcdef', '']) {
      const res = await post('/sign-in/verify', { phone: DANA, code });
      expect([res.status, await res.json()]).toEqual([400, { error: 'invalid-code' }]);
    }
    expect(await env.DB.prepare('SELECT attempts FROM hub_login_codes').first('attempts')).toBe(0);
  });

  it('gives an invited person no way in through sign-in', async () => {
    const res = await post('/sign-in/verify', { phone: YOSSI, code: '123456' });
    expect([res.status, await res.json()]).toEqual([400, { error: 'no-code' }]);
  });
});

describe('the session', () => {
  it('is signed out without a cookie, or with a forged one', async () => {
    for (const cookie of [undefined, 'merhavia_session=nope', `merhavia_session=${'a'.repeat(43)}`]) {
      const res = await getSession(cookie);
      expect([res.status, await res.json()]).toEqual([401, { error: 'signed-out' }]);
    }
  });

  it('ends when the person signs out on this device', async () => {
    const cookie = cookieOf(await signIn());

    const res = await app.request(`${HUB}/api/session`, { method: 'DELETE', headers: { cookie } }, env);
    expect(res.status).toBe(204);
    expect(res.headers.get('set-cookie')).toContain('merhavia_session=; Path=/; Max-Age=0');
    expect((await getSession(cookie)).status).toBe(401);
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM hub_sessions').first('n')).toBe(0);
  });

  it('stops working when the person is disabled', async () => {
    const cookie = cookieOf(await signIn());
    await env.DB.prepare("UPDATE hub_users SET status = 'disabled' WHERE id = 1").run();
    expect((await getSession(cookie)).status).toBe(401);
  });

  it('lasts a year', async () => {
    const cookie = cookieOf(await signIn());
    minutesLater(364 * 24 * 60);
    expect((await getSession(cookie)).status).toBe(200);
    minutesLater(2 * 24 * 60);
    expect((await getSession(cookie)).status).toBe(401);
  });
});
