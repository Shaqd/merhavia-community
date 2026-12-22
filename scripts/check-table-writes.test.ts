import { describe, expect, it } from 'vitest';
import { findViolations, type SourceFile } from './check-table-writes.ts';

const APPS = ['hub', 'events', 'football'];

function source(owner: string | null, content: string): SourceFile {
  return { path: 'file.ts', owner, isMigration: false, content };
}

function migration(owner: string, content: string): SourceFile {
  return { path: 'migration.sql', owner, isMigration: true, content };
}

function reasons(file: SourceFile): string[] {
  return findViolations(file, APPS).map((v) => `${v.line}: ${v.reason}`);
}

describe('findViolations', () => {
  it('allows an app to write its own tables', () => {
    expect(reasons(source('events', "db.prepare('INSERT INTO events_events (title) VALUES (?)')"))).toEqual([]);
    expect(reasons(source('events', 'UPDATE events_events SET status = ? WHERE id = ?'))).toEqual([]);
    expect(reasons(source('hub', 'DELETE FROM hub_users WHERE id = ?'))).toEqual([]);
  });

  it("allows reading another app's tables", () => {
    expect(reasons(source('events', 'SELECT u.display_name FROM hub_users u JOIN events_events e ON 1'))).toEqual([]);
    expect(reasons(source('events', 'INSERT INTO events_events (title) SELECT display_name FROM hub_users'))).toEqual([]);
  });

  it("flags writes to another app's tables, whatever the statement form", () => {
    expect(reasons(source('events', 'INSERT INTO hub_users (phone) VALUES (?)'))).toEqual([
      '1: writes hub_users: only hub may write it',
    ]);
    expect(reasons(source('events', 'insert or ignore into "hub_users" (phone) values (?)'))).toEqual([
      '1: writes hub_users: only hub may write it',
    ]);
    expect(reasons(source('hub', '\n\nUPDATE OR REPLACE main.events_events SET title = ?'))).toEqual([
      '3: writes events_events: only events may write it',
    ]);
    expect(reasons(source('events', 'REPLACE INTO hub_sessions VALUES (?)'))).toEqual([
      '1: writes hub_sessions: only hub may write it',
    ]);
    expect(reasons(source('football', 'DELETE FROM events_events'))).toEqual([
      '1: writes events_events: only events may write it',
    ]);
  });

  it('flags any app-table write from shared packages', () => {
    expect(reasons(source(null, 'DELETE FROM hub_sessions WHERE token = ?'))).toEqual([
      '1: writes hub_sessions: shared packages write no tables',
    ]);
  });

  it("flags migrations that change another app's tables", () => {
    expect(reasons(migration('events', 'ALTER TABLE hub_users ADD COLUMN nickname TEXT;'))).toEqual([
      '1: writes hub_users: only hub may write it',
    ]);
    expect(reasons(migration('events', 'DROP TABLE IF EXISTS hub_users;'))).toEqual([
      '1: writes hub_users: only hub may write it',
    ]);
    expect(reasons(migration('events', 'CREATE UNIQUE INDEX events_phone_idx ON hub_users (phone);'))).toEqual([
      '1: writes hub_users: only hub may write it',
    ]);
  });

  it('flags unprefixed tables and indexes in migrations', () => {
    expect(reasons(migration('events', 'CREATE TABLE IF NOT EXISTS items (id INTEGER);'))).toEqual([
      '1: items has no app prefix: name it events_...',
    ]);
    expect(reasons(migration('events', 'CREATE INDEX starts_idx ON events_events (starts_at);'))).toEqual([
      '1: starts_idx has no app prefix: name it events_...',
    ]);
  });

  it('accepts a well-formed migration with comments and an upsert', () => {
    const sql = [
      '-- We never update the hub tables from here.',
      '/* insert into hub_users is the hub job */',
      'CREATE TABLE events_items (id INTEGER PRIMARY KEY, name TEXT);',
      'CREATE INDEX events_items_name_idx ON events_items (name);',
      'INSERT INTO events_items (id, name) VALUES (1, "x") ON CONFLICT (id) DO UPDATE SET name = excluded.name;',
    ].join('\n');
    expect(reasons(migration('events', sql))).toEqual([]);
  });

  it('ignores prose and identifiers in source code that only look like SQL', () => {
    expect(reasons(source('events', "// update hub_users only from the hub\nconst msg = 'update the list';"))).toEqual([]);
    expect(reasons(source('events', 'const updated = await update(row); delete cache.hub_users;'))).toEqual([]);
  });
});
