import { APPS } from '@merhavia/auth';
import { Hono } from 'hono';
import { eventRoutes } from './events/routes';
import { requireEventsAccess, type EventsEnv } from './guard';
import { health } from './health';
import { registrationRoutes } from './registrations/routes';
import { spaceRoutes } from './spaces/routes';
import { templateRoutes } from './templates/routes';

// Only /events/api/* reaches the Worker; every other path under /events serves the React app (see
// wrangler.jsonc).
const app = new Hono<EventsEnv>().basePath(`${APPS.events.path}/api`);

// Public: the deploy check reads it (docs/DEPLOY.md).
app.route('/health', health);

// Everything registered below needs a signed-in person with Events access. Hono runs handlers in
// the order they were added, so /health above answers before this guard is reached.
app.use('*', requireEventsAccess());

app.get('/me', (c) => c.json(c.var.viewer));
app.route('/spaces', spaceRoutes);
app.route('/', templateRoutes);
app.route('/', eventRoutes);
app.route('/', registrationRoutes);

export default app;
