// Shared setup for the Events API tests: the test people, and shortcuts for sessions and requests.

import { hashToken, newSessionToken, SESSION_COOKIE } from '@merhavia/auth';
import { env, exports } from 'cloudflare:workers';

export const DANA = 1; // Events admin, so a community admin
export const YOSSI = 2; // Events member
export const RINA = 3; // signed up, but no Events access
export const DISABLED = 4; // Events member whose account was disabled
export const NOA = 5; // Events member
export const INVITED = 6; // Events member who hasn't signed up yet

export async function resetDatabase(): Promise<void> {
  // Children before parents, so foreign keys never block a delete.
  await env.DB.batch(
    [
      'events_space_members',
      'events_spaces',
      'hub_one_time_links',
      'hub_sessions',
      'hub_login_codes',
      'hub_app_memberships',
      'hub_users',
    ].map((t) => env.DB.prepare(`DELETE FROM ${t}`)),
  );
  const user = env.DB.prepare('INSERT INTO hub_users (id, display_name, phone, email, status) VALUES (?, ?, ?, ?, ?)');
  const member = env.DB.prepare('INSERT INTO hub_app_memberships (user_id, app, role) VALUES (?, ?, ?)');
  await env.DB.batch([
    user.bind(DANA, 'דנה לוי', '+972501111111', 'dana@example.com', 'active'),
    user.bind(YOSSI, 'יוסי כהן', '+972502222222', 'yossi@example.com', 'active'),
    user.bind(RINA, 'רינה כץ', '+972503333333', 'rina@example.com', 'active'),
    user.bind(DISABLED, 'אבי', '+972504444444', 'avi@example.com', 'disabled'),
    user.bind(NOA, 'נועה בר', '+972505555555', 'noa@example.com', 'active'),
    user.bind(INVITED, 'גיל', '+972506666666', null, 'invited'),
    member.bind(DANA, 'events', 'admin'),
    member.bind(DANA, 'hub', 'admin'),
    member.bind(YOSSI, 'events', 'member'),
    member.bind(RINA, 'hub', 'admin'), // a hub admin is not automatically in the Events app
    member.bind(DISABLED, 'events', 'member'),
    member.bind(NOA, 'events', 'member'),
    member.bind(INVITED, 'events', 'member'),
  ]);
}

/** A Cookie header for a new session of this person, ending at `expiresAt`. */
export async function cookieFor(userId: number, expiresAt = '2099-01-01T00:00:00Z'): Promise<string> {
  const token = newSessionToken();
  await env.DB.prepare('INSERT INTO hub_sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await hashToken(token), userId, '2026-12-21T10:00:00Z', expiresAt)
    .run();
  return `${SESSION_COOKIE}=${token}`;
}

/** Sends a request to the Events API; a body goes as JSON. */
export function call(method: string, path: string, options: { cookie?: string; body?: unknown } = {}): Promise<Response> {
  const headers: Record<string, string> = {};
  if (options.cookie !== undefined) headers.cookie = options.cookie;
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  const body = options.body === undefined ? undefined : JSON.stringify(options.body);
  return exports.default.fetch(`https://hub.test/events/api${path}`, { method, headers, body });
}
