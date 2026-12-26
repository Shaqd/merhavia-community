// SQL for templates, the common ones (without a space) and each space's own.

import { storedSettings, type EventType, type Settings } from '../../shared/settings';

export type Template = {
  id: number;
  spaceId: number | null; // null for a common template
  name: string;
  type: EventType;
  settings: Settings;
  /** The settings it was copied with, for "Reset to defaults". Null if it isn't a copy. */
  defaults: Settings | null;
  hidden: boolean;
};

type Row = Omit<Template, 'settings' | 'defaults' | 'hidden'> & { settings: string; defaults: string | null; hidden: number };

const COLUMNS = 'id, space_id AS spaceId, name, type, settings, origin_settings AS defaults, hidden';

function fromRow(row: Row): Template {
  return {
    ...row,
    settings: storedSettings(row.settings),
    defaults: row.defaults === null ? null : storedSettings(row.defaults),
    hidden: row.hidden === 1,
  };
}

export async function listCommon(db: D1Database): Promise<Template[]> {
  const { results } = await db.prepare(`SELECT ${COLUMNS} FROM events_templates WHERE space_id IS NULL ORDER BY id`).all<Row>();
  return results.map(fromRow);
}

export async function listOfSpace(db: D1Database, spaceId: number): Promise<Template[]> {
  const sql = `SELECT ${COLUMNS} FROM events_templates WHERE space_id = ? ORDER BY id`;
  return (await db.prepare(sql).bind(spaceId).all<Row>()).results.map(fromRow);
}

export async function getTemplate(db: D1Database, id: number): Promise<Template | null> {
  const row = await db.prepare(`SELECT ${COLUMNS} FROM events_templates WHERE id = ?`).bind(id).first<Row>();
  return row && fromRow(row);
}

export async function insertCommon(
  db: D1Database,
  template: { name: string; type: EventType; settings: Settings; createdBy: number },
): Promise<Template> {
  const row = await db
    .prepare(`INSERT INTO events_templates (name, type, settings, created_by) VALUES (?, ?, ?, ?) RETURNING ${COLUMNS}`)
    .bind(template.name, template.type, JSON.stringify(template.settings), template.createdBy)
    .first<Row>();
  return fromRow(row!);
}

/** The common templates that a space can still start from: not hidden, and with no copy in use there. */
export async function listCommonNotIn(db: D1Database, spaceId: number): Promise<Template[]> {
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNS} FROM events_templates t
        WHERE space_id IS NULL AND hidden = 0
          AND NOT EXISTS (SELECT 1 FROM events_templates c WHERE c.space_id = ? AND c.origin_id = t.id AND c.hidden = 0)
        ORDER BY id`,
    )
    .bind(spaceId)
    .all<Row>();
  return results.map(fromRow);
}

/**
 * Copies a template into a space, with a snapshot of its settings. It copies nothing if there is no such
 * template to copy: only common ones that aren't hidden, and the space's own.
 */
export function copyStatement(db: D1Database, copy: { from: number; spaceId: number; createdBy: number }): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO events_templates (space_id, name, type, settings, origin_id, origin_settings, created_by)
       SELECT ?1, name, type, settings, id, settings, ?3 FROM events_templates
        WHERE id = ?2 AND (space_id = ?1 OR (space_id IS NULL AND hidden = 0))
       RETURNING ${COLUMNS}`,
    )
    .bind(copy.spaceId, copy.from, copy.createdBy);
}

/** The copy, or null if nothing was copied. */
export async function copyToSpace(db: D1Database, copy: Parameters<typeof copyStatement>[1]): Promise<Template | null> {
  const row = await copyStatement(db, copy).first<Row>();
  return row && fromRow(row);
}

export type TemplateChanges = { name?: string; settings?: Settings; hidden?: boolean };

/** Saves the fields given and leaves the others as they are. */
export async function updateTemplate(db: D1Database, id: number, { name, settings, hidden }: TemplateChanges): Promise<Template> {
  const row = await db
    .prepare(
      `UPDATE events_templates
          SET name = COALESCE(?, name), settings = COALESCE(?, settings), hidden = COALESCE(?, hidden)
        WHERE id = ? RETURNING ${COLUMNS}`,
    )
    .bind(name ?? null, settings ? JSON.stringify(settings) : null, hidden === undefined ? null : Number(hidden), id)
    .first<Row>();
  return fromRow(row!);
}
