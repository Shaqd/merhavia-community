import type { Context } from 'hono';

// Every error code the API answers with, and its HTTP status. The guard's own are in guard.ts.
const STATUS = {
  'invalid-request': 400,
  'invalid-name': 400,
  'invalid-role': 400,
  'invalid-type': 400,
  'invalid-title': 400,
  'invalid-price': 400,
  'invalid-settings': 400,
  forbidden: 403,
  'not-found': 404,
} as const;

export type ErrorCode = keyof typeof STATUS;

/** What a service answers with. */
export type Result<T> = { ok: true; data: T } | { ok: false; error: ErrorCode };

export function fail(c: Context, error: ErrorCode) {
  return c.json({ error }, STATUS[error]);
}
