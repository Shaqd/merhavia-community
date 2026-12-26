// Shared setup for the hub's API tests: an app with a fake mailer and a clock the test moves, the
// test people, and shortcuts for requests and sessions.

import { hashToken, isoSeconds, newSessionToken, SESSION_COOKIE } from '@merhavia/auth';
import { env } from 'cloudflare:workers';
import { createApp, type Deps } from '../src/worker/app';
import { MailUnavailableError, type Email } from '../src/worker/mail';

export const START = new Date('2026-12-21T10:00:00Z');
export const clock = { now: START };
export const mail = { works: true, sent: [] as Email[] };

export const deps: Deps = {
  mailer: () => ({
    async send(email) {
      if (!mail.works) throw new MailUnavailableError('down');
      mail.sent.push(email);
    },
  }),
  authSecret: () => 'test-secret',
  now: () => clock.now,
};
const app = createApp(deps);

/** The test people: Dana is a system admin, Yossi an active Events member, Rina invited. */
export const DANA = 1;
export const YOSSI = 2;
export const RINA = 3;

export async function resetDatabase(): Promise<void> {
  clock.now = START;
  mail.works = true;
  mail.sent.length = 0;
  await env.DB.batch(
    ['hub_one_time_links', 'hub_sessions', 'hub_login_codes', 'hub_app_memberships', 'hub_users'].map((t) =>
      env.DB.prepare(`DELETE FROM ${t}`),
    ),
  );
  const user = env.DB.prepare('INSERT INTO hub_users (id, display_name, phone, email, status) VALUES (?, ?, ?, ?, ?)');
  const member = env.DB.prepare('INSERT INTO hub_app_memberships (user_id, app, role) VALUES (?, ?, ?)');
  await env.DB.batch([
    user.bind(DANA, 'דנה לוי', '+972501111111', 'dana@example.com', 'active'),
    user.bind(YOSSI, 'יוסי כהן', '+972502222222', 'yossi@example.com', 'active'),
    user.bind(RINA, 'רינה כץ', '+972503333333', null, 'invited'),
    member.bind(DANA, 'hub', 'admin'),
    member.bind(DANA, 'events', 'admin'),
    member.bind(YOSSI, 'events', 'member'),
  ]);
}

/** Sends a request to the hub's API; a body goes as JSON. `api` picks another app (other deps). */
export async function call(
  method: string,
  path: string,
  options: { body?: unknown; cookie?: string; api?: ReturnType<typeof createApp> } = {},
): Promise<Response> {
  const headers: Record<string, string> = {};
  if (options.cookie !== undefined) headers.cookie = options.cookie;
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  const body = options.body === undefined ? undefined : JSON.stringify(options.body);
  return (options.api ?? app).request(`https://hub.test/api${path}`, { method, headers, body }, env);
}

/** A Cookie header that signs this person in, made straight in the database. */
export async function cookieFor(userId: number): Promise<string> {
  const token = newSessionToken();
  await env.DB.prepare('INSERT INTO hub_sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await hashToken(token), userId, isoSeconds(clock.now), '2099-01-01T00:00:00Z')
    .run();
  return `${SESSION_COOKIE}=${token}`;
}

/** The `name=value` part of the response's Set-Cookie header. */
export function cookieOf(res: Response): string {
  return res.headers.get('set-cookie')!.split(';')[0]!;
}

/** The 6-digit code in the last email sent. */
export function lastCode(): string {
  return /\b(\d{6})\b/.exec(mail.sent.at(-1)!.text)![1]!;
}

export function minutesLater(minutes: number): void {
  clock.now = new Date(clock.now.getTime() + minutes * 60_000);
}

export async function count(sql: string, ...values: unknown[]): Promise<number> {
  return (await env.DB.prepare(sql).bind(...values).first<{ n: number }>())!.n;
}
