import { getSignedInUser, roleIn, type Role, type SignedInUser } from '@merhavia/auth';
import { createMiddleware } from 'hono/factory';

export type EventsEnv = { Bindings: Env; Variables: { user: SignedInUser; role: Role } };

/**
 * Lets a request through only from someone signed in (on the hub, whose cookie reaches every app on
 * the same address) who has access to the Events app. Their role is then in c.var.role.
 * The session is checked straight in the shared database through packages/auth, with no call to
 * the hub.
 */
export function requireEventsAccess(now: () => Date = () => new Date()) {
  return createMiddleware<EventsEnv>(async (c, next) => {
    const user = await getSignedInUser(c.env.DB, c.req.header('cookie'), now());
    if (user === null) return c.json({ error: 'signed-out' }, 401);
    const role = roleIn(user, 'events');
    if (role === null) return c.json({ error: 'no-access', displayName: user.displayName }, 403);
    c.set('user', user);
    c.set('role', role);
    await next();
  });
}
