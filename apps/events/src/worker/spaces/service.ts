import { normalizeName, type Role } from '@merhavia/auth';
import type { Access } from '../../shared/events';
import type { Viewer } from '../guard';
import type { Result } from '../http';
import * as repo from './repository';
import type { PersonRow, SpaceRow } from './repository';

// Who can do what with a space (docs/DESIGN.md §6):
// - Community admins see every space, create and rename spaces, and appoint space admins.
// - Space admins manage their own space's guest list, but not who its admins are.
// - Members see the spaces they are in, without the guest list.
// To anyone else, a space answers as if it didn't exist.

/** A space as one viewer sees it. The number of guests is left out for those who can't manage it. */
export type Space = { id: number; name: string; canManage: boolean; guests?: number };

/** Someone on the guest list, or who could be added to it (`role` is null). Only the first have their number shown. */
export type SpacePerson = {
  id: number;
  displayName: string;
  phone: string | null;
  phoneEnd: string; // the last 4 digits, to tell apart two people with the same name
  role: Role | null;
  access: Access;
};

export async function listSpaces(db: D1Database, viewer: Viewer): Promise<Space[]> {
  const rows = viewer.isCommunityAdmin ? await repo.listAllSpaces(db, viewer.id) : await repo.listSpacesOf(db, viewer.id);
  return rows.map((row) => seenBy(viewer, row));
}

export async function getSpace(db: D1Database, viewer: Viewer, spaceId: number): Promise<Result<Space>> {
  const row = await repo.getSpace(db, viewer.id, spaceId);
  // The same answer whether the space doesn't exist or isn't theirs to see.
  if (row === null || roleFor(viewer, row) === null) return { ok: false, error: 'not-found' };
  return { ok: true, data: seenBy(viewer, row) };
}

export async function createSpace(db: D1Database, viewer: Viewer, name: unknown): Promise<Result<Space>> {
  if (!viewer.isCommunityAdmin) return { ok: false, error: 'forbidden' };
  const spaceName = normalizeName(name);
  if (spaceName === null) return { ok: false, error: 'invalid-name' };
  const id = await repo.insertSpace(db, spaceName, viewer.id);
  return { ok: true, data: { id, name: spaceName, canManage: true, guests: 0 } };
}

export async function renameSpace(db: D1Database, viewer: Viewer, spaceId: number, name: unknown): Promise<Result<Space>> {
  const space = await getSpace(db, viewer, spaceId);
  if (!space.ok) return space;
  if (!viewer.isCommunityAdmin) return { ok: false, error: 'forbidden' };
  const spaceName = normalizeName(name);
  if (spaceName === null) return { ok: false, error: 'invalid-name' };
  await repo.setSpaceName(db, spaceId, spaceName);
  return { ok: true, data: { ...space.data, name: spaceName } };
}

/** The guest list, and the people who could be added to it: those with access to the Events app. */
export async function listPeople(db: D1Database, viewer: Viewer, spaceId: number): Promise<Result<SpacePerson[]>> {
  const space = await managedSpace(db, viewer, spaceId);
  return space.ok ? { ok: true, data: (await repo.listPeople(db, spaceId)).map(forOrganizers) } : space;
}

/**
 * Sets a person's role in a space: 'member' puts them on the guest list, 'admin' also makes them a
 * space admin, and null takes them off it. Only a community admin can appoint a space admin, or
 * change or remove one.
 */
export async function setRole(
  db: D1Database,
  viewer: Viewer,
  spaceId: number,
  userId: number,
  role: unknown,
): Promise<Result<SpacePerson>> {
  const [space, person] = await Promise.all([managedSpace(db, viewer, spaceId), repo.getPerson(db, spaceId, userId)]);
  if (!space.ok) return space;
  if (!isRoleOrNull(role)) return { ok: false, error: 'invalid-role' };
  if (person === null) return { ok: false, error: 'not-found' };
  if (!viewer.isCommunityAdmin && (role === 'admin' || person.role === 'admin')) return { ok: false, error: 'forbidden' };
  await repo.setRole(db, spaceId, userId, role);
  return { ok: true, data: forOrganizers({ ...person, role }) };
}

/** The space, if this viewer may manage it. */
export async function managedSpace(db: D1Database, viewer: Viewer, spaceId: number): Promise<Result<Space>> {
  const space = await getSpace(db, viewer, spaceId);
  return space.ok && !space.data.canManage ? { ok: false, error: 'forbidden' } : space;
}

/** The viewer's role in a space, or null if it isn't theirs to see. Community admins are admins of every space. */
function roleFor(viewer: Viewer, space: SpaceRow): Role | null {
  return viewer.isCommunityAdmin ? 'admin' : space.role;
}

function seenBy(viewer: Viewer, space: SpaceRow): Space {
  const { id, name, guests } = space;
  const canManage = roleFor(viewer, space) === 'admin';
  return canManage ? { id, name, canManage, guests } : { id, name, canManage };
}

function forOrganizers({ phone, ...person }: PersonRow): SpacePerson {
  return { ...person, phone: person.role === null ? null : phone, phoneEnd: phone.slice(-4) };
}

function isRoleOrNull(value: unknown): value is Role | null {
  return value === null || value === 'member' || value === 'admin';
}
