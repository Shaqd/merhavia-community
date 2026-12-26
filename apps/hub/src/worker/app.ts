import { Hono } from 'hono';
import { backupRoutes } from './backup/routes';
import { NotConfiguredError } from './config';
import { requireSystemAdmin } from './guard';
import { health } from './health';
import { linkRoutes } from './links/routes';
import { MailUnavailableError, type Mailer } from './mail';
import { peopleRoutes } from './people/routes';
import { signInRoutes } from './sign-in/routes';

/** What the routes need from outside: index.ts passes the real ones, tests pass fakes. */
export type Deps = {
  mailer(env: Env): Mailer;
  authSecret(env: Env): string;
  now(): Date;
};

// Only /api/* reaches the Worker; every other path serves the React app (see wrangler.jsonc).
export function createApp(deps: Deps) {
  const app = new Hono<{ Bindings: Env }>().basePath('/api');
  app.route('/health', health);
  app.route('/', signInRoutes(deps));
  app.route('/', linkRoutes(deps));
  // Every /api/admin/* route, including any added later, is for signed-in system admins only.
  app.use('/admin/*', requireSystemAdmin(deps.now));
  app.route('/', peopleRoutes(deps));
  app.route('/', backupRoutes);

  app.onError((error, c) => {
    if (error instanceof MailUnavailableError) {
      console.error(error.message);
      return c.json({ error: 'email-unavailable' }, 503);
    }
    if (error instanceof NotConfiguredError) return c.json({ error: 'not-configured' }, 503);
    console.error(error);
    return c.json({ error: 'internal' }, 500);
  });
  return app;
}
