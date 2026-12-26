import { Hono } from 'hono';
import type { AdminEnv } from '../guard';
import { latestBackup } from './job';

// For system admins (the guard in app.ts): whether the nightly backup is running.
export const backupRoutes = new Hono<AdminEnv>().get('/admin/backup', async (c) =>
  c.json({ latest: await latestBackup(c.env.BACKUPS) }),
);
