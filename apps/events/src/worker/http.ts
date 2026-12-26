import { israelDay } from '@merhavia/auth';
import type { Context } from 'hono';
import type { EventsEnv, Viewer } from './guard';

// Every error code the API answers with, and its HTTP status. The guard's own are in guard.ts.
const STATUS = {
  'invalid-request': 400,
  'invalid-name': 400,
  'invalid-role': 400,
  'invalid-type': 400,
  'invalid-title': 400,
  'invalid-price': 400,
  'invalid-settings': 400,
  'invalid-day': 400,
  'invalid-time': 400,
  'invalid-register-by': 400,
  'invalid-people': 400,
  forbidden: 403,
  'not-found': 404,
  'invalid-status': 409, // the event can't go from the status it has to this one
  'event-over': 409, // closed or cancelled, so it has to be reopened first
  'registration-closed': 409, // after the last day, for a member; or not published yet
  'not-a-guest': 409, // only people on the space's guest list can be registered
} as const;

export type ErrorCode = keyof typeof STATUS;

/** What a service answers with. */
export type Result<T> = { ok: true; data: T } | { ok: false; error: ErrorCode };

/** Who is asking, and today's date in Israel. What they see, what is past and what they may do depend on these. */
export type Asking = { viewer: Viewer; today: string };

export function asking(c: Context<EventsEnv>): Asking {
  return { viewer: c.var.viewer, today: israelDay(new Date()) };
}

export function fail(c: Context, error: ErrorCode) {
  return c.json({ error }, STATUS[error]);
}
