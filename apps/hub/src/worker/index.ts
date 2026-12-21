import { createApp } from './app';
import { backUpDatabase } from './backup/job';
import { authSecret } from './config';
import { mailerFor } from './mail';

const app = createApp({
  mailer: mailerFor,
  authSecret,
  now: () => new Date(),
});

export default {
  fetch: app.fetch,
  // The nightly backup, on the cron in wrangler.jsonc. A failure shows in the Worker's logs.
  async scheduled(controller, env) {
    const { key, bytes } = await backUpDatabase(env.DB, env.BACKUPS, new Date(controller.scheduledTime));
    console.log(`Backup saved: ${key} (${bytes} bytes)`);
  },
} satisfies ExportedHandler<Env>;
