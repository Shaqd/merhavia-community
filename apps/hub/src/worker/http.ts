import { cookieDomainFor, getSignedInUser, SESSION_COOKIE, sessionCookie } from '@merhavia/auth';
import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

/**
 * The JSON body as a record of strings, or null if the request isn't JSON. Requiring the JSON
 * content type also blocks cross-site form posts: a browser can't send it from another site
 * without a CORS preflight, which these routes never allow.
 */
export async function readJsonBody(c: Context): Promise<Record<string, unknown> | null> {
  if (!c.req.header('content-type')?.toLowerCase().startsWith('application/json')) return null;
  const body: unknown = await c.req.json().catch(() => null);
  return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
}

export function stringField(body: Record<string, unknown>, name: string): string | null {
  const value = body[name];
  return typeof value === 'string' ? value : null;
}

// Every error code the API answers with, and its HTTP status.
const STATUS: Record<string, ContentfulStatusCode> = {
  'invalid-request': 400,
  'invalid-phone': 400,
  'invalid-email': 400,
  'invalid-name': 400,
  'invalid-role': 400,
  'invalid-code': 400,
  'wrong-code': 400,
  'no-code': 400,
  'not-active': 403,
  'not-yourself': 403,
  'unknown-phone': 404,
  'not-found': 404,
  'phone-taken': 409,
  disabled: 409,
  'link-invalid': 410,
  'too-many-codes': 429,
  'too-many-attempts': 429,
  'daily-limit': 429,
};

/** Answers with an error code, plus how many tries are left when the result says. */
export function fail(c: Context, result: { error: string; attemptsLeft?: number }) {
  const { error, attemptsLeft } = result;
  return c.json(attemptsLeft === undefined ? { error } : { error, attemptsLeft }, STATUS[error] ?? 400);
}

/** The Domain for the session cookie on this request (see cookieDomainFor). */
export function cookieDomainOf(c: Context<{ Bindings: Env }>): string | undefined {
  return cookieDomainFor(new URL(c.req.url).host, c.env.COOKIE_DOMAIN);
}

/** Sets the cookie for a new session and answers with the person now signed in. */
export async function signedIn(c: Context<{ Bindings: Env }>, sessionToken: string, now: Date) {
  c.header('Set-Cookie', sessionCookie(sessionToken, cookieDomainOf(c)));
  const user = await getSignedInUser(c.env.DB, `${SESSION_COOKIE}=${sessionToken}`, now);
  return c.json({ user });
}
