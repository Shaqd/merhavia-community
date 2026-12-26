import { getSignedInUser, isJsonRequest, isSystemAdmin, roleIn } from '@merhavia/auth';
import { createMiddleware } from 'hono/factory';
import { fail } from './http';

/**
 * Who is asking. A community admin has the role 'admin' in the Events app, given on the hub. A system
 * admin can do everything a community admin can, and also edits the common templates. What people may
 * do in one space is in that space's own guest list (spaces/service.ts).
 */
export type Viewer = { id: number; displayName: string; isSystemAdmin: boolean; isCommunityAdmin: boolean };

export type EventsEnv = { Bindings: Env; Variables: { viewer: Viewer } };

/**
 * Lets a request through only from someone signed in (on the hub, whose cookie reaches every app on
 * the same address) who has access to the Events app. They are then in c.var.viewer.
 * The session is checked straight in the shared database through packages/auth, with no call to
 * the hub.
 *
 * It also refuses any write that isn't JSON, for the reason in packages/auth/src/request.ts. That is
 * checked here so that no route can forget it; a write with nothing to say sends {}.
 */
export function requireEventsAccess(now: () => Date = () => new Date()) {
  return createMiddleware<EventsEnv>(async (c, next) => {
    const user = await getSignedInUser(c.env.DB, c.req.header('cookie'), now());
    if (user === null) return c.json({ error: 'signed-out' }, 401);
    const role = roleIn(user, 'events');
    if (role === null) return c.json({ error: 'no-access', displayName: user.displayName }, 403);
    const isRead = c.req.method === 'GET' || c.req.method === 'HEAD';
    if (!isRead && !isJsonRequest(c.req.raw)) return fail(c, 'invalid-request');
    c.set('viewer', {
      id: user.id,
      displayName: user.displayName,
      isSystemAdmin: isSystemAdmin(user),
      isCommunityAdmin: role === 'admin',
    });
    await next();
  });
}
