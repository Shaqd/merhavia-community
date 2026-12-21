import { isoSeconds } from '@merhavia/auth';
import { dumpDatabase } from './dump';

// The nightly backup (docs/DESIGN.md §11): a dump of the whole database into Workers KV, where
// each one expires by itself after BACKUP_KEEP_DAYS. One key per day (d1/2026-12-21.sql), so a
// second run on the same day replaces that day's backup.

export const BACKUP_KEEP_DAYS = 90;

export async function backUpDatabase(
  db: D1Database,
  backups: KVNamespace,
  now: Date,
): Promise<{ key: string; bytes: number }> {
  const sql = await dumpDatabase(db, now);
  const key = `d1/${now.toISOString().slice(0, 10)}.sql`;
  const bytes = new TextEncoder().encode(sql).byteLength;
  await backups.put(key, sql, {
    expirationTtl: BACKUP_KEEP_DAYS * 24 * 60 * 60,
    metadata: { takenAt: isoSeconds(now), bytes },
  });
  return { key, bytes };
}

export type BackupInfo = { key: string; takenAt: string; bytes: number };

/** The newest backup, for the People page. Keys sort by date, and at most 90 exist. */
export async function latestBackup(backups: KVNamespace): Promise<BackupInfo | null> {
  const { keys } = await backups.list<{ takenAt: string; bytes: number }>({ prefix: 'd1/' });
  const newest = keys.at(-1);
  return newest?.metadata ? { key: newest.name, ...newest.metadata } : null;
}
