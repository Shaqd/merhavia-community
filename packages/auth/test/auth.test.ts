import { describe, expect, it } from 'vitest';
import {
  APPS,
  appAt,
  appUrl,
  cookieDomainFor,
  expiredSessionCookie,
  hashToken,
  isoSeconds,
  isAppId,
  isSessionToken,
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
    expect(sessionCookie('t0k', undefined)).toBe(
      'merhavia_session=t0k; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax',
    );
  });

  it('carries the parent domain when given one, and expires with the same domain', () => {
    expect(sessionCookie('t0k', 'example.org')).toMatch(/; Domain=example\.org$/);
    expect(expiredSessionCookie('example.org')).toBe(
      'merhavia_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax; Domain=example.org',
    );
  });

  it('is read back from a Cookie header among others', () => {
    expect(readCookie('a=1; merhavia_session=xyz; b=2', 'merhavia_session')).toBe('xyz');
    expect(readCookie('merhavia_session_old=1', 'merhavia_session')).toBeUndefined();
    expect(readCookie(null, 'merhavia_session')).toBeUndefined();
  });
});

describe('cookieDomainFor', () => {
  const parent = 'dahan-eldad.workers.dev';

  it('uses the parent domain for any app under it', () => {
    expect(cookieDomainFor('merhavia-hub.dahan-eldad.workers.dev', parent)).toBe(parent);
    expect(cookieDomainFor('MERHAVIA-BBQ.dahan-eldad.workers.dev:443', parent)).toBe(parent);
    expect(cookieDomainFor('dahan-eldad.workers.dev', `.${parent}`)).toBe(parent);
  });

  it('leaves other hosts with a host-only cookie', () => {
    expect(cookieDomainFor('localhost:5173', parent)).toBeUndefined();
    expect(cookieDomainFor('evil-dahan-eldad.workers.dev', parent)).toBeUndefined();
    expect(cookieDomainFor('merhavia-hub.dahan-eldad.workers.dev', undefined)).toBeUndefined();
  });
});

describe('isoSeconds', () => {
  it('matches the tables’ strftime format', () => {
    expect(isoSeconds(new Date('2026-12-21T13:40:26.789Z'))).toBe('2026-12-21T13:40:26Z');
  });
});

describe('apps and roles', () => {
  it('knows the apps on the domain, and nothing inherited from Object', () => {
    expect(Object.keys(APPS)).toEqual(['hub', 'bbq']);
    expect(isAppId('bbq')).toBe(true);
    expect(isAppId('football')).toBe(false);
    expect(isAppId('toString')).toBe(false);
  });

  it("reads a person's role in an app", () => {
    const user = { memberships: [{ app: 'hub', role: 'admin' as const }, { app: 'bbq', role: 'member' as const }] };
    expect(roleIn(user, 'hub')).toBe('admin');
    expect(roleIn(user, 'bbq')).toBe('member');
    expect(roleIn(user, 'football')).toBeNull();
  });
});

describe('app addresses', () => {
  it('are the deployed ones, or the local dev ports', () => {
    expect(appUrl('bbq', false)).toBe('https://merhavia-bbq.dahan-eldad.workers.dev');
    expect(appUrl('bbq', true)).toBe('http://localhost:5174');
  });

  it('name the app a page is on, only for addresses on the apps themselves', () => {
    expect(appAt('https://merhavia-bbq.dahan-eldad.workers.dev/events/3?x=1#y', false)).toBe('bbq');
    expect(appAt('https://merhavia-hub.dahan-eldad.workers.dev/', false)).toBe('hub');
    expect(appAt('http://localhost:5174/', true)).toBe('bbq');
    for (const url of [
      'http://localhost:5174/', // a dev address in production
      'http://merhavia-bbq.dahan-eldad.workers.dev/', // not https
      'https://merhavia-bbq.dahan-eldad.workers.dev.example.com/',
      'https://evil.example/https://merhavia-bbq.dahan-eldad.workers.dev',
      'https://user@evil.example',
      '//evil.example',
      'javascript:alert(1)',
      '/relative',
      '',
    ]) {
      expect([url, appAt(url, false)]).toEqual([url, null]);
    }
    expect(appAt('https://merhavia-bbq.dahan-eldad.workers.dev/', true)).toBeNull();
    expect(appAt('http://localhost:9999/', true)).toBeNull();
  });
});
