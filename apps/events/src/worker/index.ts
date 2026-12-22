import { APPS } from '@merhavia/auth';
import { Hono } from 'hono';
import { requireEventsAccess, type EventsEnv } from './guard';
import { health } from './health';

// Only /events/api/* reaches the Worker; every other path under /events serves the React app (see
// wrangler.jsonc).
const app = new Hono<EventsEnv>().basePath(`${APPS.events.path}/api`);

// Public: the deploy check reads it (docs/DEPLOY.md).
app.route('/health', health);

// Everything registered below needs a signed-in person with Events access. Hono runs handlers in
// the order they were added, so /health above answers before this guard is reached.
app.use('*', requireEventsAccess());

// Who is signed in, and their role here.
app.get('/me', (c) => {
  const { id, displayName } = c.var.user;
  return c.json({ user: { id, displayName }, role: c.var.role });
});

export default app;
