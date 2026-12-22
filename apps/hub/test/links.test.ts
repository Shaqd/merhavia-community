import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/worker/app';
import { NotConfiguredError } from '../src/worker/config';
import { unavailableMailer } from '../src/worker/mail';
import { call, clock, cookieFor, cookieOf, count, DANA, deps, lastCode, mail, minutesLater, resetDatabase, RINA, YOSSI } from './helpers';

let admin: string; // Dana's cookie

beforeEach(async () => {
  await resetDatabase();
  admin = await cookieFor(DANA);
});

/** A new link for this person, made by Dana: an invite for Rina, a sign-in link for Yossi. */
async function linkFor(userId: number): Promise<string> {
  const res = await call('POST', `/admin/people/${userId}/link`, { cookie: admin, body: {} });
  expect(res.status).toBe(201);
  return (await res.json<{ link: { token: string } }>()).link.token;
}

const check = (token: unknown) => call('POST', '/links/check', { body: { token } });
const inviteCode = (token: string, email: string) => call('POST', '/links/invite/code', { body: { token, email } });
const accept = (token: string, code: string) => call('POST', '/links/invite/accept', { body: { token, code } });
const signInWith = (token: unknown) => call('POST', '/links/sign-in', { body: { token } });

describe('accepting an invite', () => {
  it('confirms the email with a code, activates the person and signs them in', async () => {
    const token = await linkFor(RINA);
    expect(await (await check(token)).json()).toEqual({ purpose: 'invite', displayName: 'רינה כץ' });

    const sent = await inviteCode(token, '  Rina@Example.COM ');
    expect([sent.status, await sent.json()]).toEqual([200, { email: 'rina@example.com' }]);
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0]).toMatchObject({ to: 'rina@example.com', subject: expect.stringContaining('confirm your email') });

    const res = await accept(token, lastCode());
    expect(res.status).toBe(200);
    expect((await res.json<{ user: unknown }>()).user).toMatchObject({ id: RINA, email: 'rina@example.com' });
    const session = await call('GET', '/session', { cookie: cookieOf(res) });
    expect(session.status).toBe(200);

    expect(await env.DB.prepare('SELECT email, status FROM hub_users WHERE id = ?').bind(RINA).first()).toEqual({
      email: 'rina@example.com',
      status: 'active',
    });
    // The invite is spent, and Rina now signs in like everyone else.
    expect((await check(token)).status).toBe(410);
    expect((await call('POST', '/sign-in/code', { body: { phone: '0503333333' } })).status).toBe(200);
  });

  it('takes the address of the newest code, which is the only one that works', async () => {
    const token = await linkFor(RINA);
    await inviteCode(token, 'first@example.com');
    const firstCode = lastCode();
    await inviteCode(token, 'second@example.com');

    if (firstCode !== lastCode()) {
      const old = await accept(token, firstCode);
      expect(await old.json()).toEqual({ error: 'wrong-code', attemptsLeft: 4 });
    }
    expect((await accept(token, lastCode())).status).toBe(200);
    expect(await env.DB.prepare('SELECT email FROM hub_users WHERE id = ?').bind(RINA).first()).toEqual({
      email: 'second@example.com',
    });
  });

  it('rejects a bad address, and wrong or malformed codes', async () => {
    const token = await linkFor(RINA);
    const bad = await inviteCode(token, 'rina-at-example');
    expect([bad.status, await bad.json()]).toEqual([400, { error: 'invalid-email' }]);
    expect(mail.sent).toHaveLength(0);

    await inviteCode(token, 'rina@example.com');
    const wrong = lastCode() === '000000' ? '111111' : '000000';
    expect(await (await accept(token, wrong)).json()).toEqual({ error: 'wrong-code', attemptsLeft: 4 });
    expect(await (await accept(token, '12345')).json()).toEqual({ error: 'invalid-code' });
    expect(await env.DB.prepare('SELECT status FROM hub_users WHERE id = ?').bind(RINA).first()).toEqual({ status: 'invited' });
  });

  it('follows the code limits: per person per hour, and when email is down', async () => {
    const token = await linkFor(RINA);
    for (let i = 0; i < 5; i++) expect((await inviteCode(token, 'rina@example.com')).status).toBe(200);
    const sixth = await inviteCode(token, 'rina@example.com');
    expect([sixth.status, await sixth.json()]).toEqual([429, { error: 'too-many-codes' }]);

    minutesLater(61);
    mail.works = false;
    const down = await inviteCode(token, 'rina@example.com');
    expect([down.status, await down.json()]).toEqual([503, { error: 'email-unavailable' }]);
  });

  it('lets only one of two simultaneous accepts through', async () => {
    const token = await linkFor(RINA);
    await inviteCode(token, 'rina@example.com');
    const code = lastCode();
    const results = await Promise.all([accept(token, code), accept(token, code)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(await count('SELECT COUNT(*) AS n FROM hub_sessions WHERE user_id = ?', RINA)).toBe(1);
  });
});

describe('one-time sign-in links', () => {
  it('sign the person in once', async () => {
    const token = await linkFor(YOSSI);
    expect(await (await check(token)).json()).toEqual({ purpose: 'sign_in', displayName: 'יוסי כהן' });

    const res = await signInWith(token);
    expect(res.status).toBe(200);
    expect((await res.json<{ user: unknown }>()).user).toMatchObject({ id: YOSSI, memberships: [{ app: 'events', role: 'member' }] });
    expect((await call('GET', '/session', { cookie: cookieOf(res) })).status).toBe(200);

    const again = await signInWith(token);
    expect([again.status, await again.json()]).toEqual([410, { error: 'link-invalid' }]);
  });

  it('let only one of two simultaneous uses through', async () => {
    const token = await linkFor(YOSSI);
    const results = await Promise.all([signInWith(token), signInWith(token)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 410]);
    expect(await count('SELECT COUNT(*) AS n FROM hub_sessions WHERE user_id = ?', YOSSI)).toBe(1);
  });

  it('work without email or AUTH_SECRET, so the first admin can get in before Resend', async () => {
    const bare = createApp({
      ...deps,
      mailer: () => unavailableMailer,
      authSecret: () => {
        throw new NotConfiguredError('no secret');
      },
    });
    const token = await linkFor(YOSSI);
    expect((await call('POST', '/links/check', { api: bare, body: { token } })).status).toBe(200);
    expect((await call('POST', '/links/sign-in', { api: bare, body: { token } })).status).toBe(200);
  });
});

describe('links stop working', () => {
  it('after they expire', async () => {
    const invite = await linkFor(RINA);
    const signIn = await linkFor(YOSSI);
    minutesLater(24 * 60);
    expect((await signInWith(signIn)).status).toBe(410);
    expect((await check(invite)).status).toBe(200);
    clock.now = new Date('2026-12-28T10:00:00Z');
    expect((await check(invite)).status).toBe(410);
    expect((await inviteCode(invite, 'rina@example.com')).status).toBe(410);
  });

  it('once a newer link replaces them', async () => {
    const older = await linkFor(YOSSI);
    const newer = await linkFor(YOSSI);
    expect((await signInWith(older)).status).toBe(410);
    expect((await signInWith(newer)).status).toBe(200);
  });

  it('when they no longer fit the person', async () => {
    const invite = await linkFor(RINA);
    const signIn = await linkFor(YOSSI);
    await call('PATCH', `/admin/people/${RINA}`, { cookie: admin, body: { disabled: true } });
    await call('PATCH', `/admin/people/${YOSSI}`, { cookie: admin, body: { disabled: true } });
    expect((await check(invite)).status).toBe(410);
    expect((await inviteCode(invite, 'rina@example.com')).status).toBe(410);
    expect((await signInWith(signIn)).status).toBe(410);
  });

  it('when used for the other purpose', async () => {
    const invite = await linkFor(RINA);
    const signIn = await linkFor(YOSSI);
    expect((await signInWith(invite)).status).toBe(410);
    expect((await inviteCode(signIn, 'yossi@example.com')).status).toBe(410);
    expect((await accept(signIn, '123456')).status).toBe(410);
    expect(mail.sent).toHaveLength(0);
  });

  it('for tokens that were never made', async () => {
    for (const token of ['', 'abc', 'a'.repeat(43), 42, null]) {
      const res = await check(token);
      expect([token, res.status, await res.json()]).toEqual([token, 410, { error: 'link-invalid' }]);
      expect((await signInWith(token)).status).toBe(410);
    }
  });
});
