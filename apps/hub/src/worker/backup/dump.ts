/**
 * The whole shared database, every app's tables, as SQL that rebuilds it in an empty database:
 * first the tables, then their rows, then indexes and triggers (last, so restoring rows doesn't
 * fire them). Restoring is `wrangler d1 execute <database> --file <dump>` (docs/DEPLOY.md).
 *
 * All rows are read in one batch, which D1 runs as one transaction, so the dump is a consistent
 * snapshot even if someone writes while it runs. Each statement ends with ";" and a line break,
 * and no row spans lines: line breaks inside text are written as char(10).
 */
export async function dumpDatabase(db: D1Database, takenAt: Date): Promise<string> {
  // sqlite_* and _cf_* are SQLite's and D1's own. GLOB, not LIKE: in LIKE, "_" matches any character.
  const { results: objects } = await db
    .prepare(
      `SELECT type, name, sql FROM sqlite_master
        WHERE sql IS NOT NULL AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*'
        ORDER BY rowid`,
    )
    .all<{ type: string; name: string; sql: string }>();
  const tables = objects.filter((o) => o.type === 'table');
  const reads = tables.length
    ? await db.batch<Record<string, unknown>>(tables.map((t) => db.prepare(`SELECT * FROM ${sqlName(t.name)}`)))
    : [];

  const lines = [`-- Merhavia community database, ${takenAt.toISOString()}`, 'PRAGMA defer_foreign_keys = true;'];
  for (const table of tables) lines.push(`${table.sql};`);
  tables.forEach((table, i) => {
    for (const row of reads[i]!.results) {
      const columns = Object.keys(row).map(sqlName).join(', ');
      const values = Object.values(row).map(sqlValue).join(', ');
      lines.push(`INSERT INTO ${sqlName(table.name)} (${columns}) VALUES (${values});`);
    }
  });
  for (const other of objects) if (other.type !== 'table') lines.push(`${other.sql};`);
  return `${lines.join('\n')}\n`;
}

function sqlName(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

/** A value as D1 returns it, written as a SQL literal. Anything unexpected fails the backup loudly. */
export function sqlValue(value: unknown): string {
  if (value === null) return 'NULL';
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'string') {
    // Quotes are doubled; line breaks and NUL go outside the quotes, so every row stays on one line.
    const text = value.replaceAll("'", "''").replace(/[\0\n\r]/g, (c) => `'||char(${c.charCodeAt(0)})||'`);
    return `'${text}'`;
  }
  // D1 returns BLOBs as arrays of bytes.
  if (Array.isArray(value) || value instanceof ArrayBuffer || ArrayBuffer.isView(value)) {
    const bytes = Array.isArray(value)
      ? Uint8Array.from(value as number[])
      : value instanceof ArrayBuffer
        ? new Uint8Array(value)
        : new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    return `X'${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}'`;
  }
  throw new Error(`Can't write ${String(value)} (${typeof value}) into a backup`);
}
