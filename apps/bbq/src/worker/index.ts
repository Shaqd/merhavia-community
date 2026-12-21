import { Hono } from 'hono';
import { requireBbqAccess, type BbqEnv } from './guard';
import { health } from './health';

// Only /api/* reaches the Worker; every other path serves the React app (see wrangler.jsonc).
const app = new Hono<BbqEnv>().basePath('/api');

// Public: the deploy check reads it (docs/DEPLOY.md).
app.route('/health', health);

// Everything registered below needs a signed-in person with BBQ access. Hono runs handlers in
// the order they were added, so /health above answers before this guard is reached.
app.use('*', requireBbqAccess());

// Who is signed in, and their role here.
app.get('/me', (c) => {
  const { id, displayName } = c.var.user;
  return c.json({ user: { id, displayName }, role: c.var.role });
});

export default app;
