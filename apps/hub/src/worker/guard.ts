import { getSignedInUser, roleIn, type SignedInUser } from '@merhavia/auth';
import { createMiddleware } from 'hono/factory';

export type AdminEnv = { Bindings: Env; Variables: { admin: SignedInUser } };

/** Lets a request through only from a signed-in hub admin, who is then available as c.var.admin. */
export function requireHubAdmin(now: () => Date) {
  return createMiddleware<AdminEnv>(async (c, next) => {
    const user = await getSignedInUser(c.env.DB, c.req.header('cookie'), now());
    if (user === null) return c.json({ error: 'signed-out' }, 401);
    if (roleIn(user, 'hub') !== 'admin') return c.json({ error: 'forbidden' }, 403);
    c.set('admin', user);
    await next();
  });
}
