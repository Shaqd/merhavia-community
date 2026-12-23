import { readJsonBody } from '@merhavia/auth';
import { Hono, type Context } from 'hono';
import type { Deps } from '../app';
import { fail, signedIn, stringField } from '../http';
import type { SignInContext } from '../sign-in/service';
import { acceptInvite, checkLink, sendInviteCode, useSignInLink } from './service';

// The /link page posts the token from its URL fragment to these routes (links/service.ts).
export function linkRoutes(deps: Deps) {
  const context = (c: Context<{ Bindings: Env }>): SignInContext => ({
    db: c.env.DB,
    mailer: deps.mailer(c.env),
    secret: deps.authSecret(c.env),
    now: deps.now(),
  });

  return (
    new Hono<{ Bindings: Env }>()
      // Who the link is for, or 410 if it can't be used.
      .post('/links/check', async (c) => {
        const body = await readJsonBody(c.req.raw);
        const token = body && stringField(body, 'token');
        if (token === null) return fail(c, { error: 'link-invalid' });
        const result = await checkLink(c.env.DB, token, deps.now());
        return result.ok ? c.json({ purpose: result.purpose, displayName: result.displayName }) : fail(c, result);
      })
      // Invite step 1: email in, confirmation code sent there.
      .post('/links/invite/code', async (c) => {
        const body = await readJsonBody(c.req.raw);
        const token = body && stringField(body, 'token');
        const email = body && stringField(body, 'email');
        if (token === null || email === null) return fail(c, { error: 'invalid-email' });
        const result = await sendInviteCode(context(c), token, email);
        return result.ok ? c.json({ email: result.email }) : fail(c, result);
      })
      // Invite step 2: code in, session cookie out.
      .post('/links/invite/accept', async (c) => {
        const body = await readJsonBody(c.req.raw);
        const token = body && stringField(body, 'token');
        const code = body && stringField(body, 'code');
        if (token === null || code === null) return fail(c, { error: 'invalid-code' });
        const ctx = context(c);
        const result = await acceptInvite(ctx, token, code);
        return result.ok ? signedIn(c, result.sessionToken, ctx.now) : fail(c, result);
      })
      // One-time sign-in link: token in, session cookie out. Works without email or AUTH_SECRET.
      .post('/links/sign-in', async (c) => {
        const body = await readJsonBody(c.req.raw);
        const token = body && stringField(body, 'token');
        if (token === null) return fail(c, { error: 'link-invalid' });
        const now = deps.now();
        const result = await useSignInLink(c.env.DB, token, now);
        return result.ok ? signedIn(c, result.sessionToken, now) : fail(c, result);
      })
  );
}
