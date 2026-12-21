import { APPS, isAppId, type AppId, type Role, type SignedInUser } from '@merhavia/auth';
import { normalizeName, normalizePhone } from '../fields';
import { createLink, type NewLink } from '../links/service';
import * as repo from './repository';
import type { Person } from './repository';

// Hub admins manage people (docs/DESIGN.md §5): add a person and send them an invite link, edit
// their name, phone and app access, disable them, and make one-time links.

type InputError = 'invalid-request' | 'invalid-name' | 'invalid-phone' | 'invalid-role';
type Roles = Partial<Record<AppId, Role | null>>;
type PersonInput = { displayName?: string; phone?: string; disabled?: boolean; roles: Roles };

export type CreateResult = { ok: true; person: Person; link: NewLink } | { ok: false; error: InputError | 'phone-taken' };
export type UpdateResult =
  | { ok: true; person: Person }
  | { ok: false; error: InputError | 'phone-taken' | 'not-found' | 'not-yourself' };
export type LinkResult = { ok: true; link: NewLink } | { ok: false; error: 'not-found' | 'disabled' };

export { listPeople } from './repository';

/** Adds an invited person with the given app access, and makes their invite link. */
export async function createPerson(
  db: D1Database,
  admin: SignedInUser,
  body: Record<string, unknown>,
  now: Date,
): Promise<CreateResult> {
  if ('disabled' in body) return { ok: false, error: 'invalid-request' };
  const parsed = parsePersonInput(body);
  if (!parsed.ok) return parsed;
  const { displayName, phone, roles } = parsed.input;
  if (displayName === undefined) return { ok: false, error: 'invalid-name' };
  if (phone === undefined) return { ok: false, error: 'invalid-phone' };

  const grants = Object.entries(roles).flatMap(([app, role]) =>
    role ? [repo.insertRoleByPhone(db, phone, app as AppId, role)] : [],
  );
  let id: number;
  try {
    const [inserted] = await db.batch([repo.insertPerson(db, { displayName, phone }), ...grants]);
    id = (inserted!.results[0] as { id: number }).id;
  } catch (error) {
    if (repo.isPhoneTaken(error)) return { ok: false, error: 'phone-taken' };
    throw error;
  }

  const link = await createLink(db, { userId: id, purpose: 'invite', createdBy: admin.id, now });
  return { ok: true, person: (await repo.getPerson(db, id))!, link };
}

/**
 * Changes what the body names: displayName, phone, disabled (true or false) and roles (per app, a
 * role or null for no access). All changes apply together or not at all. Admins can't disable
 * themselves or drop their own hub admin role, so the hub always keeps at least one admin.
 */
export async function updatePerson(
  db: D1Database,
  admin: SignedInUser,
  id: number,
  body: Record<string, unknown>,
): Promise<UpdateResult> {
  const parsed = parsePersonInput(body);
  if (!parsed.ok) return parsed;
  const input = parsed.input;

  const person = await repo.getPerson(db, id);
  if (person === null) return { ok: false, error: 'not-found' };
  if (id === admin.id && (input.disabled === true || ('hub' in input.roles && input.roles.hub !== 'admin'))) {
    return { ok: false, error: 'not-yourself' };
  }

  const statements: D1PreparedStatement[] = [];
  if (input.displayName !== undefined) statements.push(repo.setName(db, id, input.displayName));
  if (input.phone !== undefined) statements.push(repo.setPhone(db, id, input.phone));
  for (const [app, role] of Object.entries(input.roles)) statements.push(repo.setRole(db, id, app as AppId, role ?? null));
  if (input.disabled === true) statements.push(...repo.disable(db, id));
  if (input.disabled === false) statements.push(repo.enable(db, id));
  if (statements.length === 0) return { ok: true, person };

  try {
    await db.batch(statements);
  } catch (error) {
    if (repo.isPhoneTaken(error)) return { ok: false, error: 'phone-taken' };
    throw error;
  }
  return { ok: true, person: (await repo.getPerson(db, id))! };
}

/**
 * A new one-time link for a person: an invite while they are invited, a sign-in link once they are
 * active. Either replaces the previous link of its kind.
 */
export async function newLinkFor(db: D1Database, admin: SignedInUser, id: number, now: Date): Promise<LinkResult> {
  const person = await repo.getPerson(db, id);
  if (person === null) return { ok: false, error: 'not-found' };
  if (person.status === 'disabled') return { ok: false, error: 'disabled' };
  const purpose = person.status === 'invited' ? 'invite' : 'sign_in';
  return { ok: true, link: await createLink(db, { userId: id, purpose, createdBy: admin.id, now }) };
}

/** Reads the fields a body may carry. Each is optional here; createPerson requires name and phone. */
function parsePersonInput(body: Record<string, unknown>): { ok: true; input: PersonInput } | { ok: false; error: InputError } {
  const input: PersonInput = { roles: {} };

  if (body.displayName !== undefined) {
    const name = typeof body.displayName === 'string' ? normalizeName(body.displayName) : null;
    if (name === null) return { ok: false, error: 'invalid-name' };
    input.displayName = name;
  }
  if (body.phone !== undefined) {
    const phone = typeof body.phone === 'string' ? normalizePhone(body.phone) : null;
    if (phone === null) return { ok: false, error: 'invalid-phone' };
    input.phone = phone;
  }
  if (body.disabled !== undefined) {
    if (typeof body.disabled !== 'boolean') return { ok: false, error: 'invalid-request' };
    input.disabled = body.disabled;
  }
  if (body.roles !== undefined) {
    if (typeof body.roles !== 'object' || body.roles === null || Array.isArray(body.roles)) {
      return { ok: false, error: 'invalid-role' };
    }
    for (const [app, role] of Object.entries(body.roles)) {
      if (!isAppId(app)) return { ok: false, error: 'invalid-role' };
      const allowed: readonly Role[] = APPS[app].roles;
      if (role !== null && !allowed.includes(role as Role)) return { ok: false, error: 'invalid-role' };
      input.roles[app] = role as Role | null;
    }
  }
  return { ok: true, input };
}
