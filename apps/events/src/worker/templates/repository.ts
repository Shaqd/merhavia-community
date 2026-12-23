// SQL for templates, the common ones (without a space) and each space's own.

import type { EventType, Settings } from '../../shared/settings';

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
    settings: JSON.parse(row.settings) as Settings,
    defaults: row.defaults === null ? null : (JSON.parse(row.defaults) as Settings),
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

export async function insertCommon(db: D1Database, name: string, type: EventType, settings: Settings): Promise<Template> {
  const row = await db
    .prepare(`INSERT INTO events_templates (name, type, settings) VALUES (?, ?, ?) RETURNING ${COLUMNS}`)
    .bind(name, type, JSON.stringify(settings))
    .first<Row>();
  return fromRow(row!);
}

/**
 * Copies a template into a space, with a snapshot of its settings. Null if there is no such template
 * to copy: only common ones that aren't hidden, and the space's own.
 */
export async function copyToSpace(db: D1Database, fromId: number, spaceId: number): Promise<Template | null> {
  const row = await db
    .prepare(
      `INSERT INTO events_templates (space_id, name, type, settings, origin_id, origin_settings)
       SELECT ?1, name, type, settings, id, settings FROM events_templates
        WHERE id = ?2 AND (space_id = ?1 OR (space_id IS NULL AND hidden = 0))
       RETURNING ${COLUMNS}`,
    )
    .bind(spaceId, fromId)
    .first<Row>();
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
