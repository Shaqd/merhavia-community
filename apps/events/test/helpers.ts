// Shared setup for the Events API tests: the test people, and shortcuts for sessions and requests.

import { hashToken, israelDay, newSessionToken, SESSION_COOKIE } from '@merhavia/auth';
import { env, exports } from 'cloudflare:workers';
import type { EventStatus } from '../src/shared/events';
import { amountOwed, type Price, type Settings } from '../src/shared/settings';

export const DANA = 1; // Events admin, so a community admin
export const YOSSI = 2; // Events member
export const RINA = 3; // signed up, but no access to Events
export const DISABLED = 4; // Events member whose account was disabled
export const NOA = 5; // Events member
export const INVITED = 6; // Events member who hasn't signed up yet
export const GAL = 7; // system admin, never given a role in Events

export async function resetDatabase(): Promise<void> {
  // Children before parents, so foreign keys never block a delete.
  await env.DB.batch(
    [
      'events_registrations',
      'events_events',
      'events_templates',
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
    user.bind(GAL, 'גל', '+972507777777', 'gal@example.com', 'active'),
    member.bind(DANA, 'events', 'admin'),
    member.bind(YOSSI, 'events', 'member'),
    member.bind(RINA, 'hub', 'member'), // not an admin there, so not a system admin
    member.bind(DISABLED, 'events', 'member'),
    member.bind(NOA, 'events', 'member'),
    member.bind(INVITED, 'events', 'member'),
    member.bind(GAL, 'hub', 'admin'),
  ]);
}

export const ADULTS = 1;
export const FAMILIES = 2;

/**
 * Two spaces. Noa is the admin of the adults', where Yossi is a member; Yossi is the admin of the
 * families', where Noa isn't on the guest list. Dana is a community admin and in neither.
 */
export async function addSpaces(): Promise<void> {
  const space = env.DB.prepare('INSERT INTO events_spaces (id, name) VALUES (?, ?)');
  const member = env.DB.prepare('INSERT INTO events_space_members (space_id, user_id, role) VALUES (?, ?, ?)');
  await env.DB.batch([
    space.bind(ADULTS, 'על האש מבוגרים'),
    space.bind(FAMILIES, 'יום העצמאות'),
    member.bind(ADULTS, NOA, 'admin'),
    member.bind(ADULTS, YOSSI, 'member'),
    member.bind(FAMILIES, YOSSI, 'admin'),
  ]);
}

/** A date this many days from today, in Israel. */
export function inDays(days: number): string {
  const date = new Date(`${israelDay(new Date())}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export const SETTINGS: Settings = {
  title: 'BBQ',
  location: 'The park',
  about: '',
  price: { kind: 'fixed', amount: 20_000 },
  extras: {},
  membersSee: { guests: true, money: false },
};

type EventRow = {
  space?: number;
  status?: EventStatus;
  day?: string;
  time?: string | null;
  registerBy?: string | null;
  settings?: Partial<Settings>;
};

/** Puts an event straight into the database and returns its id. */
export async function addEvent(row: EventRow = {}): Promise<number> {
  const { space = ADULTS, status = 'open', day = inDays(7), time = null, registerBy = null } = row;
  const { title, location, about, ...details } = { ...SETTINGS, ...row.settings };
  const added = await env.DB.prepare(
    `INSERT INTO events_events (space_id, type, title, day, time, register_by, location, about, status, details, created_by, updated_by)
     VALUES (?1, 'shared_bbq', ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10) RETURNING id`,
  )
    .bind(space, title, day, time, registerBy, location, about, status, JSON.stringify(details), DANA)
    .first<{ id: number }>();
  return added!.id;
}

type RegistrationRow = { adults?: number; children?: number; price?: Price; by?: number; cancelled?: boolean };

/** Puts a registration straight into the database: made by the person themself, unless `by` says who made it. */
export async function addRegistration(eventId: number, userId: number, row: RegistrationRow = {}): Promise<void> {
  const { adults = 2, children = 0, price = SETTINGS.price, by = userId, cancelled = false } = row;
  await env.DB.prepare(
    `INSERT INTO events_registrations (event_id, user_id, adults, children, price, owed, cancelled_at, created_by, updated_by)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)`,
  )
    .bind(eventId, userId, adults, children, JSON.stringify(price), amountOwed(price, { adults, children }), cancelled ? '2026-12-21T10:00:00Z' : null, by)
    .run();
}

/** A Cookie header for a new session of this person, ending at `expiresAt`. */
export async function cookieFor(userId: number, expiresAt = '2099-01-01T00:00:00Z'): Promise<string> {
  const token = newSessionToken();
  await env.DB.prepare('INSERT INTO hub_sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await hashToken(token), userId, '2026-12-21T10:00:00Z', expiresAt)
    .run();
  return `${SESSION_COOKIE}=${token}`;
}

/** Sends a request as this person and returns the status and the JSON answer. */
export async function send(method: string, path: string, cookie: string, body?: unknown): Promise<[number, unknown]> {
  const res = await call(method, path, { cookie, body });
  return [res.status, await res.json()];
}

export const NOT_FOUND = [404, { error: 'not-found' }];
export const FORBIDDEN = [403, { error: 'forbidden' }];

/** Sends a request to the Events API; a body goes as JSON. */
export function call(method: string, path: string, options: { cookie?: string; body?: unknown } = {}): Promise<Response> {
  const headers: Record<string, string> = {};
  if (options.cookie !== undefined) headers.cookie = options.cookie;
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  const body = options.body === undefined ? undefined : JSON.stringify(options.body);
  return exports.default.fetch(`https://hub.test/events/api${path}`, { method, headers, body });
}
