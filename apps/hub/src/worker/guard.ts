import { getSignedInUser, isSystemAdmin, type SignedInUser } from '@merhavia/auth';
import { createMiddleware } from 'hono/factory';

export type AdminEnv = { Bindings: Env; Variables: { admin: SignedInUser } };

/** Lets a request through only from a signed-in system admin, who is then available as c.var.admin. */
export function requireSystemAdmin(now: () => Date) {
  return createMiddleware<AdminEnv>(async (c, next) => {
    const user = await getSignedInUser(c.env.DB, c.req.header('cookie'), now());
    if (user === null) return c.json({ error: 'signed-out' }, 401);
    if (!isSystemAdmin(user)) return c.json({ error: 'forbidden' }, 403);
    c.set('admin', user);
    await next();
  });
}
