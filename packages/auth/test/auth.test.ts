import { describe, expect, it } from 'vitest';
import {
  APPS,
  expiredSessionCookie,
  hashToken,
  isoSeconds,
  israelDay,
  israelMoment,
  isAppId,
  isSessionToken,
  isSystemAdmin,
  newSessionToken,
  readCookie,
  roleIn,
  sessionCookie,
} from '../src/index';

describe('session tokens', () => {
  it('are 32 random bytes in base64url, different every time', () => {
    const tokens = new Set(Array.from({ length: 50 }, newSessionToken));
    expect(tokens.size).toBe(50);
    for (const token of tokens) expect(isSessionToken(token)).toBe(true);
  });

  it('rejects anything that is not a token', () => {
    for (const bad of ['', 'abc', `${newSessionToken()}x`, `${newSessionToken().slice(1)}=`, 'a'.repeat(42) + '/']) {
      expect(isSessionToken(bad)).toBe(false);
    }
  });

  it('hash to hex SHA-256', async () => {
    // SHA-256("abc"), from FIPS 180-2.
    expect(await hashToken('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('session cookie', () => {
  it('is HttpOnly, Secure, SameSite=Lax and lasts a year', () => {
    expect(sessionCookie('t0k')).toBe(
      'merhavia_session=t0k; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax',
    );
  });

  it('is removed by an expired cookie with the same attributes', () => {
    expect(expiredSessionCookie()).toBe('merhavia_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax');
  });

  it('is read back from a Cookie header among others', () => {
    expect(readCookie('a=1; merhavia_session=xyz; b=2', 'merhavia_session')).toBe('xyz');
    expect(readCookie('merhavia_session_old=1', 'merhavia_session')).toBeUndefined();
    expect(readCookie(null, 'merhavia_session')).toBeUndefined();
  });
});

describe('isoSeconds', () => {
  it('matches the tables’ strftime format', () => {
    expect(isoSeconds(new Date('2026-12-21T13:40:26.789Z'))).toBe('2026-12-21T13:40:26Z');
  });
});

describe('apps and roles', () => {
  it('knows the apps on the domain, and nothing inherited from Object', () => {
    expect(Object.keys(APPS)).toEqual(['hub', 'events']);
    expect(isAppId('events')).toBe(true);
    expect(isAppId('football')).toBe(false);
    expect(isAppId('toString')).toBe(false);
  });

  it("reads a person's role in an app", () => {
    const user = { memberships: [{ app: 'events', role: 'member' as const }] };
    expect(roleIn(user, 'events')).toBe('member');
    expect(roleIn(user, 'hub')).toBeNull();
    expect(roleIn(user, 'football')).toBeNull();
  });

  it('makes a system admin an admin of every app, whatever role they were given in it', () => {
    const user = { memberships: [{ app: 'hub', role: 'admin' as const }, { app: 'events', role: 'member' as const }] };
    expect(isSystemAdmin(user)).toBe(true);
    for (const app of ['hub', 'events', 'football']) expect([app, roleIn(user, app)]).toEqual([app, 'admin']);
  });

  it("doesn't take an admin of one app for a system admin", () => {
    expect(isSystemAdmin({ memberships: [] })).toBe(false);
    expect(isSystemAdmin({ memberships: [{ app: 'events', role: 'admin' }, { app: 'hub', role: 'member' }] })).toBe(false);
    expect(roleIn({ memberships: [{ app: 'events', role: 'admin' }] }, 'hub')).toBeNull();
  });
});

it('knows what day it is in Israel, in winter and in summer', () => {
  // Midnight is 22:00 UTC in winter and 21:00 in summer.
  expect(israelDay(new Date('2027-01-14T21:59:59Z'))).toBe('2027-01-14');
  expect(israelDay(new Date('2027-01-14T22:00:00Z'))).toBe('2027-01-15');
  expect(israelDay(new Date('2027-07-01T20:59:59Z'))).toBe('2027-07-01');
  expect(israelDay(new Date('2027-07-01T21:00:00Z'))).toBe('2027-07-02');
});

it('knows which moment a time in Israel is, in winter, in summer and on the days the clocks change', () => {
  const at = (day: string, time: string) => israelMoment(day, time).toISOString();
  expect(at('2027-01-15', '18:30')).toBe('2027-01-15T16:30:00.000Z');
  expect(at('2027-07-01', '18:30')).toBe('2027-07-01T15:30:00.000Z');
  // Summer time starts on Friday 26 March 2027 at 02:00, and ends on Sunday 31 October at 02:00.
  expect([at('2027-03-26', '01:30'), at('2027-03-26', '03:30')]).toEqual(['2027-03-25T23:30:00.000Z', '2027-03-26T00:30:00.000Z']);
  expect([at('2027-10-31', '00:30'), at('2027-10-31', '02:30')]).toEqual(['2027-10-30T21:30:00.000Z', '2027-10-31T00:30:00.000Z']);
});
