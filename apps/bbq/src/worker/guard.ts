import { getSignedInUser, roleIn, type Role, type SignedInUser } from '@merhavia/auth';
import { createMiddleware } from 'hono/factory';

export type BbqEnv = { Bindings: Env; Variables: { user: SignedInUser; role: Role } };

/**
 * Lets a request through only from someone signed in (on the hub, which shares its cookie with
 * every app on the domain) who has access to the BBQ app. Their role is then in c.var.role.
 * The session is checked straight in the shared database through packages/auth, with no call to
 * the hub.
 */
export function requireBbqAccess(now: () => Date = () => new Date()) {
  return createMiddleware<BbqEnv>(async (c, next) => {
    const user = await getSignedInUser(c.env.DB, c.req.header('cookie'), now());
    if (user === null) return c.json({ error: 'signed-out' }, 401);
    const role = roleIn(user, 'bbq');
    if (role === null) return c.json({ error: 'no-access', displayName: user.displayName }, 403);
    c.set('user', user);
    c.set('role', role);
    await next();
  });
}
