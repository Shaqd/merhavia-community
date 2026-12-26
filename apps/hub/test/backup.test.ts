import { applyD1Migrations, createScheduledController } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { BACKUP_KEEP_DAYS, backUpDatabase } from '../src/worker/backup/job';
import worker from '../src/worker/index';
import { call, cookieFor, DANA, resetDatabase, YOSSI } from './helpers';

// A backup is only as good as its restore, so the main test restores one into an emptied database,
// one statement at a time in order as `wrangler d1 execute --file` does, and compares every row.

const NIGHT = new Date('2026-12-22T01:30:00Z');

type Snapshot = Record<string, unknown[]>;

/**
 * Every table, index and trigger (sorted: a restore creates indexes after the rows, so SQLite
 * lists them in another order), and every row of every table in rowid order.
 */
async function snapshot(): Promise<{ schema: unknown[]; rows: Snapshot }> {
  const { results: schema } = await env.DB.prepare(
    "SELECT type, name, sql FROM sqlite_master WHERE name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*' ORDER BY rowid",
  ).all<{ type: string; name: string; sql: string | null }>();
  const rows: Snapshot = {};
  for (const { name } of schema.filter((o) => o.type === 'table')) {
    rows[name] = (await env.DB.prepare(`SELECT * FROM "${name}" ORDER BY rowid`).all()).results;
  }
  schema.sort((a, b) => `${a.type} ${a.name}`.localeCompare(`${b.type} ${b.name}`));
  return { schema, rows };
}

async function dropEverything(tables: string[]): Promise<void> {
  // Children before parents, so foreign keys never block a drop.
  await env.DB.batch(tables.toReversed().map((t) => env.DB.prepare(`DROP TABLE "${t}"`)));
}

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_EVENTS_MIGRATIONS, 'events_migrations');
  await resetDatabase();
  for (const key of (await env.BACKUPS.list()).keys) await env.BACKUPS.delete(key.name);
});

describe('the nightly backup', () => {
  it('keeps each backup for 90 days, one per day', async () => {
    await backUpDatabase(env.DB, env.BACKUPS, NIGHT);
    await backUpDatabase(env.DB, env.BACKUPS, new Date('2026-12-22T09:00:00Z'));
    await backUpDatabase(env.DB, env.BACKUPS, new Date('2026-12-23T01:30:00Z'));

    const { keys } = await env.BACKUPS.list();
    expect(keys.map((k) => [k.name, k.metadata])).toEqual([
      ['d1/2026-12-22.sql', { takenAt: '2026-12-22T09:00:00Z', bytes: expect.any(Number) }],
      ['d1/2026-12-23.sql', { takenAt: '2026-12-23T01:30:00Z', bytes: expect.any(Number) }],
    ]);
    // KV counts the time to live from when the backup is written, on the real clock.
    const expiresIn = keys[0]!.expiration! - Date.now() / 1000;
    expect(expiresIn).toBeGreaterThan(BACKUP_KEEP_DAYS * 86400 - 60);
    expect(expiresIn).toBeLessThanOrEqual(BACKUP_KEEP_DAYS * 86400);
  });

  it('runs on the Worker cron, named for the night it ran', async () => {
    const controller = createScheduledController({ scheduledTime: NIGHT, cron: '30 1 * * *' });
    await worker.scheduled(controller, env);
    const backup = await env.BACKUPS.get('d1/2026-12-22.sql');
    expect(backup).toContain('INSERT INTO "hub_users"');
    expect(backup).toContain("'dana@example.com'");
  });

  it('shows system admins the newest backup, and no one else', async () => {
    expect((await call('GET', '/admin/backup')).status).toBe(401);
    expect((await call('GET', '/admin/backup', { cookie: await cookieFor(YOSSI) })).status).toBe(403);

    const admin = await cookieFor(DANA);
    expect(await (await call('GET', '/admin/backup', { cookie: admin })).json()).toEqual({ latest: null });
    await backUpDatabase(env.DB, env.BACKUPS, new Date('2026-12-21T01:30:00Z'));
    const { bytes } = await backUpDatabase(env.DB, env.BACKUPS, NIGHT);
    expect(await (await call('GET', '/admin/backup', { cookie: admin })).json()).toEqual({
      latest: { key: 'd1/2026-12-22.sql', takenAt: '2026-12-22T01:30:00Z', bytes },
    });
  });

  // Last: it drops every table, so a failure here can't take the other tests down with it.
  it('restores into an empty database exactly as it was', async () => {
    // Two events, the first of which points at the second, which doesn't exist yet when it is restored.
    const event = env.DB.prepare(
      `INSERT INTO events_events (id, space_id, type, title, day, location, about, details, from_event_id, created_by, updated_by)
       VALUES (?1, 1, 'shared_bbq', 'על האש חורף', '2027-01-15', '', 'שורה' || char(10) || 'שורה', '{"price":{"kind":"free"}}', ?2, ?3, ?3)`,
    );
    await env.DB.batch([
      env.DB.prepare("INSERT INTO events_spaces (id, name, created_by) VALUES (1, 'על האש מבוגרים', ?)").bind(DANA),
      event.bind(2, null, DANA),
      event.bind(1, 2, DANA),
    ]);
    // Values that are easy to get wrong in SQL, in a test-only table with a trigger and an index.
    await env.DB.batch([
      env.DB.prepare('CREATE TABLE test_values (id INTEGER PRIMARY KEY, text TEXT, num, data BLOB)'),
      env.DB.prepare('CREATE TABLE test_log (n INTEGER)'),
      env.DB.prepare('CREATE INDEX test_values_text ON test_values (text)'),
      env.DB.prepare('CREATE TRIGGER test_count AFTER INSERT ON test_values BEGIN INSERT INTO test_log VALUES (1); END'),
    ]);
    const insert = env.DB.prepare('INSERT INTO test_values (text, num, data) VALUES (?, ?, ?)');
    await env.DB.batch([
      insert.bind("it's a \"quote\"; DROP TABLE x;--", -42, null),
      insert.bind('two\nlines\r\nand a tab\there; then;\na statement-like end', 0.1, null),
      insert.bind('עברית ו-emoji 🔥', 1e21, new Uint8Array([0, 1, 254, 255])),
      insert.bind('', null, new Uint8Array([])),
      insert.bind(null, 9007199254740991, null),
    ]);
    const before = await snapshot();
    expect(before.rows.test_log).toHaveLength(5);

    const { key, bytes } = await backUpDatabase(env.DB, env.BACKUPS, NIGHT);
    const sql = await env.BACKUPS.get(key);
    expect(key).toBe('d1/2026-12-22.sql');
    expect(new TextEncoder().encode(sql!).byteLength).toBe(bytes);
    expect(sql!.split('\n')[0]).toBe('-- Merhavia community database, 2026-12-22T01:30:00.000Z');

    await dropEverything(Object.keys(before.rows));
    expect((await snapshot()).schema).toEqual([]);
    const statements = sql!.split(';\n').filter((s) => s.trim() !== '');
    await env.DB.batch(statements.map((s) => env.DB.prepare(s)));

    // Same tables, indexes and trigger, same rows, and the trigger didn't fire again on restore.
    expect(await snapshot()).toEqual(before);
  });
});
