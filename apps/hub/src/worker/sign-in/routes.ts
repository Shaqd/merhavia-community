import { expiredSessionCookie, getSignedInUser, readCookie, SESSION_COOKIE } from '@merhavia/auth';
import { Hono, type Context } from 'hono';
import type { Deps } from '../app';
import { cookieDomainOf, fail, readJsonBody, signedIn, stringField } from '../http';
import { requestSignInCode, signOut, verifySignInCode, type SignInContext } from './service';

export function signInRoutes(deps: Deps) {
  const context = (c: Context<{ Bindings: Env }>): SignInContext => ({
    db: c.env.DB,
    mailer: deps.mailer(c.env),
    secret: deps.authSecret(c.env),
    now: deps.now(),
  });

  return (
    new Hono<{ Bindings: Env }>()
      // Step 1: phone number in, code sent to the person's email.
      .post('/sign-in/code', async (c) => {
        const body = await readJsonBody(c);
        const phone = body && stringField(body, 'phone');
        if (phone === null) return fail(c, { error: 'invalid-phone' });
        const result = await requestSignInCode(context(c), phone);
        return result.ok ? c.json({ maskedEmail: result.maskedEmail }) : fail(c, result);
      })
      // Step 2: phone number and code in, session cookie out.
      .post('/sign-in/verify', async (c) => {
        const body = await readJsonBody(c);
        const phone = body && stringField(body, 'phone');
        const code = body && stringField(body, 'code');
        if (phone === null || code === null) return fail(c, { error: 'invalid-code' });
        const ctx = context(c);
        const result = await verifySignInCode(ctx, phone, code);
        return result.ok ? signedIn(c, result.sessionToken, ctx.now) : fail(c, result);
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
        c.header('Set-Cookie', expiredSessionCookie(cookieDomainOf(c)));
        return c.body(null, 204);
      })
  );
}
