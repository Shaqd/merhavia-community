import { normalizeName } from '@merhavia/auth';
import { isEventType } from '../../shared/settings';
import type { Viewer } from '../guard';
import type { Result } from '../http';
import { parseSettings } from '../settings';
import { managedSpace, type Space } from '../spaces/service';
import * as repo from './repository';
import type { Template, TemplateChanges } from './repository';

// Who can do what with templates (docs/DESIGN.md §6):
// - System admins write and edit the common templates.
// - Whoever manages a space edits that space's own, and copies common ones into it.
// Every copy is detached: changing a template never changes the copies made from it.

/** The common templates, hidden ones included, for a system admin to edit. */
export async function listCommon(db: D1Database, viewer: Viewer): Promise<Result<Template[]>> {
  return viewer.isSystemAdmin ? { ok: true, data: await repo.listCommon(db) } : { ok: false, error: 'forbidden' };
}

/** A space's own templates, and the common ones that can be copied into it. */
export async function listOfSpace(
  db: D1Database,
  viewer: Viewer,
  spaceId: number,
): Promise<Result<{ space: Space; templates: Template[]; common: Template[] }>> {
  const [space, templates, common] = await Promise.all([
    managedSpace(db, viewer, spaceId),
    repo.listOfSpace(db, spaceId),
    repo.listCommon(db),
  ]);
  if (!space.ok) return space;
  return { ok: true, data: { space: space.data, templates, common: common.filter((t) => !t.hidden) } };
}

export async function createCommon(db: D1Database, viewer: Viewer, body: Record<string, unknown>): Promise<Result<Template>> {
  if (!viewer.isSystemAdmin) return { ok: false, error: 'forbidden' };
  const { type } = body;
  if (!isEventType(type)) return { ok: false, error: 'invalid-type' };
  const name = normalizeName(body.name);
  if (name === null) return { ok: false, error: 'invalid-name' };
  const settings = parseSettings(type, body.settings);
  if (!settings.ok) return settings;
  return { ok: true, data: await repo.insertCommon(db, { name, type, settings: settings.data, createdBy: viewer.id }) };
}

export async function copyToSpace(db: D1Database, viewer: Viewer, spaceId: number, from: unknown): Promise<Result<Template>> {
  const space = await managedSpace(db, viewer, spaceId);
  if (!space.ok) return space;
  if (typeof from !== 'number') return { ok: false, error: 'invalid-request' };
  const copy = await repo.copyToSpace(db, { from, spaceId, createdBy: viewer.id });
  return copy === null ? { ok: false, error: 'not-found' } : { ok: true, data: copy };
}

/** Changes a template's name or settings, or hides it or shows it again. The type never changes. */
export async function updateTemplate(
  db: D1Database,
  viewer: Viewer,
  id: number,
  body: Record<string, unknown>,
): Promise<Result<Template>> {
  const template = await repo.getTemplate(db, id);
  if (template === null) return { ok: false, error: 'not-found' };
  if (template.spaceId === null) {
    if (!viewer.isSystemAdmin) return { ok: false, error: 'forbidden' };
  } else {
    const space = await managedSpace(db, viewer, template.spaceId);
    if (!space.ok) return space;
  }

  const changes: TemplateChanges = {};
  if (body.name !== undefined) {
    const name = normalizeName(body.name);
    if (name === null) return { ok: false, error: 'invalid-name' };
    changes.name = name;
  }
  if (body.settings !== undefined) {
    const settings = parseSettings(template.type, body.settings);
    if (!settings.ok) return settings;
    changes.settings = settings.data;
  }
  if (body.hidden !== undefined) {
    if (typeof body.hidden !== 'boolean') return { ok: false, error: 'invalid-request' };
    changes.hidden = body.hidden;
  }
  return { ok: true, data: await repo.updateTemplate(db, id, changes) };
}
