import {
  cookieDomainFor,
  expiredSessionCookie,
  getSignedInUser,
  readCookie,
  SESSION_COOKIE,
  sessionCookie,
} from '@merhavia/auth';
import { Hono, type Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { Deps } from '../app';
import { readJsonBody, stringField } from '../http';
import { requestSignInCode, signOut, verifySignInCode, type SignInContext } from './service';

const STATUS: Record<string, ContentfulStatusCode> = {
  'invalid-phone': 400,
  'invalid-code': 400,
  'wrong-code': 400,
  'no-code': 400,
  'unknown-phone': 404,
  'not-active': 403,
  'too-many-codes': 429,
  'too-many-attempts': 429,
  'daily-limit': 429,
};

export function signInRoutes(deps: Deps) {
  const context = (c: Context<{ Bindings: Env }>): SignInContext => ({
    db: c.env.DB,
    mailer: deps.mailer(c.env),
    secret: deps.authSecret(c.env),
    now: deps.now(),
  });
  const cookieDomain = (c: Context<{ Bindings: Env }>) => cookieDomainFor(new URL(c.req.url).host, c.env.COOKIE_DOMAIN);

  return (
    new Hono<{ Bindings: Env }>()
      // Step 1: phone number in, code sent to the person's email.
      .post('/sign-in/code', async (c) => {
        const body = await readJsonBody(c);
        const phone = body && stringField(body, 'phone');
        if (phone === null) return c.json({ error: 'invalid-phone' }, 400);
        const result = await requestSignInCode(context(c), phone);
        return result.ok ? c.json({ maskedEmail: result.maskedEmail }) : c.json({ error: result.error }, STATUS[result.error]);
      })
      // Step 2: phone number and code in, session cookie out.
      .post('/sign-in/verify', async (c) => {
        const body = await readJsonBody(c);
        const phone = body && stringField(body, 'phone');
        const code = body && stringField(body, 'code');
        if (phone === null || code === null) return c.json({ error: 'invalid-code' }, 400);
        const result = await verifySignInCode(context(c), phone, code);
        if (!result.ok) {
          const body = 'attemptsLeft' in result ? { error: result.error, attemptsLeft: result.attemptsLeft } : { error: result.error };
          return c.json(body, STATUS[result.error]);
        }
        c.header('Set-Cookie', sessionCookie(result.sessionToken, cookieDomain(c)));
        const user = await getSignedInUser(c.env.DB, `${SESSION_COOKIE}=${result.sessionToken}`, deps.now());
        return c.json({ user });
      })
      // Who is signed in on this device.
      .get('/session', async (c) => {
        const user = await getSignedInUser(c.env.DB, c.req.header('cookie'), deps.now());
        return user === null ? c.json({ error: 'signed-out' }, 401) : c.json({ user });
      })
      // Sign out this device: the session row goes, and so does the cookie.
      .delete('/session', async (c) => {
        const token = readCookie(c.req.header('cookie'), SESSION_COOKIE);
        if (token) await signOut(c.env.DB, token);
        c.header('Set-Cookie', expiredSessionCookie(cookieDomain(c)));
        return c.body(null, 204);
      })
  );
}
