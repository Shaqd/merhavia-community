import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { ADULTS, addSpaces, cookieFor, DANA, FAMILIES, FORBIDDEN, NOA, NOT_FOUND, resetDatabase, send, YOSSI } from './helpers';

const GAL = 7; // the app admin

// Two common templates, one of them hidden, and one of the families' own.
const PAID = 1;
const HIDDEN = 2;
const FAMILIES_OWN = 3;

const SETTINGS = { title: 'BBQ', location: '', price: { kind: 'fixed', amount: 20_000 }, extras: {} };
const OTHER = { title: 'Big BBQ', location: 'The park', price: { kind: 'free' }, extras: {} };

let gal: string;
let dana: string;
let noa: string;
let yossi: string;

beforeEach(async () => {
  await resetDatabase();
  await addSpaces();
  const template = env.DB.prepare(
    "INSERT INTO events_templates (id, space_id, name, type, settings, hidden) VALUES (?, ?, ?, 'shared_bbq', ?, ?)",
  );
  await env.DB.batch([
    env.DB.prepare("INSERT INTO hub_users (id, display_name, phone, email, status) VALUES (?, 'גל', '+972507777777', 'gal@example.com', 'active')").bind(GAL),
    env.DB.prepare("INSERT INTO hub_app_memberships (user_id, app, role) VALUES (?, 'events', 'member')").bind(GAL),
    env.DB.prepare('INSERT INTO events_app_admins (user_id) VALUES (?)').bind(GAL),
    template.bind(PAID, null, 'Paid', JSON.stringify(SETTINGS), 0),
    template.bind(HIDDEN, null, 'Old', JSON.stringify(SETTINGS), 1),
    template.bind(FAMILIES_OWN, FAMILIES, 'Ours', JSON.stringify(SETTINGS), 0),
  ]);
  gal = await cookieFor(GAL);
  dana = await cookieFor(DANA);
  noa = await cookieFor(NOA);
  yossi = await cookieFor(YOSSI);
});

type Template = { id: number; name: string; settings: unknown; defaults: unknown; hidden: boolean };

async function templatesOf(spaceId: number, cookie: string): Promise<{ templates: Template[]; common: Template[] }> {
  return (await send('GET', `/spaces/${spaceId}/templates`, cookie))[1] as { templates: Template[]; common: Template[] };
}

/** Copies a template into the adults' space as its admin and returns the copy. */
async function copy(from: number): Promise<Template> {
  const [status, body] = await send('POST', `/spaces/${ADULTS}/templates`, noa, { from });
  expect(status).toBe(201);
  return (body as { template: Template }).template;
}

describe('common templates', () => {
  it('are listed, created and edited by the app admin only', async () => {
    const [status, body] = await send('GET', '/templates', gal);
    expect([status, (body as { templates: Template[] }).templates.map((t) => [t.id, t.hidden])]).toEqual([
      200,
      [
        [PAID, false],
        [HIDDEN, true],
      ],
    ]);
    const added = { type: 'byo_bbq', name: ' New  one ', settings: { ...OTHER, extras: { grills: 3 } } };
    expect(await send('POST', '/templates', gal, added)).toEqual([
      201,
      {
        template: {
          id: 4,
          spaceId: null,
          name: 'New one',
          type: 'byo_bbq',
          settings: { ...OTHER, extras: { grills: 3 } },
          defaults: null,
          hidden: false,
        },
      },
    ]);
    expect(await send('PATCH', `/templates/${PAID}`, gal, { settings: OTHER })).toMatchObject([200, { template: { settings: OTHER } }]);

    // Not even for a community admin.
    for (const cookie of [dana, noa, yossi]) {
      expect(await send('GET', '/templates', cookie)).toEqual(FORBIDDEN);
      expect(await send('POST', '/templates', cookie, added)).toEqual(FORBIDDEN);
      expect(await send('PATCH', `/templates/${PAID}`, cookie, { name: 'x' })).toEqual(FORBIDDEN);
    }
  });

  it('need a known type, a name and valid settings', async () => {
    const good = { type: 'shared_bbq', name: 'x', settings: SETTINGS };
    for (const [changes, error] of [
      [{ type: 'football' }, 'invalid-type'],
      [{ type: 'toString' }, 'invalid-type'],
      [{ name: ' ' }, 'invalid-name'],
      [{ settings: { ...SETTINGS, title: '' } }, 'invalid-title'],
      [{ settings: { ...SETTINGS, price: { kind: 'fixed', amount: 0 } } }, 'invalid-price'],
      [{ settings: undefined }, 'invalid-settings'],
    ] as const) {
      expect(await send('POST', '/templates', gal, { ...good, ...changes })).toEqual([400, { error }]);
    }
  });
});

describe("a space's templates", () => {
  it('are for whoever manages the space, with the common ones it can copy', async () => {
    for (const cookie of [gal, dana, yossi]) {
      expect(await templatesOf(FAMILIES, cookie)).toMatchObject({
        space: { id: FAMILIES, name: 'יום העצמאות' },
        templates: [{ id: FAMILIES_OWN, name: 'Ours' }],
        common: [{ id: PAID, name: 'Paid' }], // not the hidden one
      });
    }
    expect((await templatesOf(ADULTS, noa)).templates).toEqual([]);
  });

  it('are closed to members, and answer as if they did not exist to anyone else', async () => {
    const adults = await copy(PAID);
    expect(await send('GET', `/spaces/${ADULTS}/templates`, yossi)).toEqual(FORBIDDEN);
    expect(await send('POST', `/spaces/${ADULTS}/templates`, yossi, { from: PAID })).toEqual(FORBIDDEN);
    expect(await send('PATCH', `/templates/${adults.id}`, yossi, { name: 'x' })).toEqual(FORBIDDEN);

    for (const [method, there, missing, body] of [
      ['GET', `/spaces/${FAMILIES}/templates`, '/spaces/999/templates'],
      ['POST', `/spaces/${FAMILIES}/templates`, '/spaces/999/templates', { from: PAID }],
      ['PATCH', `/templates/${FAMILIES_OWN}`, '/templates/999', { name: 'x' }],
    ] as const) {
      expect([method, await send(method, there, noa, body)]).toEqual([method, NOT_FOUND]);
      expect([method, await send(method, missing, noa, body)]).toEqual([method, NOT_FOUND]);
    }
    expect((await templatesOf(FAMILIES, yossi)).templates).toMatchObject([{ id: FAMILIES_OWN, name: 'Ours' }]);
  });

  it('are copies that never change with the original, nor change it', async () => {
    const mine = await copy(PAID);
    expect(mine).toMatchObject({ spaceId: ADULTS, name: 'Paid', type: 'shared_bbq', settings: SETTINGS, defaults: SETTINGS });

    await send('PATCH', `/templates/${PAID}`, gal, { settings: { ...SETTINGS, title: 'Changed later' } });
    expect((await templatesOf(ADULTS, noa)).templates).toEqual([mine]);

    // The defaults stay as they were copied, so a reset goes back to them.
    expect(await send('PATCH', `/templates/${mine.id}`, noa, { settings: OTHER })).toEqual([
      200,
      { template: { ...mine, settings: OTHER } },
    ]);
    expect((await templatesOf(ADULTS, noa)).common).toMatchObject([{ settings: { title: 'Changed later' } }]);
  });

  it("can be copied from the space's own, but not from a hidden common one or another space's", async () => {
    const first = await copy(PAID);
    await send('PATCH', `/templates/${first.id}`, noa, { settings: OTHER });
    expect(await copy(first.id)).toMatchObject({ settings: OTHER, defaults: OTHER });

    for (const from of [HIDDEN, FAMILIES_OWN, 999]) {
      expect([from, await send('POST', `/spaces/${ADULTS}/templates`, noa, { from })]).toEqual([from, NOT_FOUND]);
    }
    expect(await send('POST', `/spaces/${ADULTS}/templates`, noa, { from: '1' })).toEqual([400, { error: 'invalid-request' }]);
    expect((await templatesOf(ADULTS, noa)).templates).toHaveLength(2);
  });

  it('are hidden and shown again, and each change leaves the rest alone', async () => {
    const mine = await copy(PAID);
    const patch = (body: unknown) => send('PATCH', `/templates/${mine.id}`, noa, body);
    expect(await patch({ hidden: true })).toEqual([200, { template: { ...mine, hidden: true } }]);
    expect(await patch({ name: 'Ours' })).toEqual([200, { template: { ...mine, name: 'Ours', hidden: true } }]);
    expect(await patch({ hidden: false })).toEqual([200, { template: { ...mine, name: 'Ours' } }]);
    // The type and the defaults aren't theirs to change.
    expect(await patch({ type: 'byo_bbq', defaults: OTHER })).toEqual([200, { template: { ...mine, name: 'Ours' } }]);

    for (const [body, error] of [
      [{ name: '' }, 'invalid-name'],
      [{ settings: { ...SETTINGS, price: null } }, 'invalid-price'],
      [{ hidden: 1 }, 'invalid-request'],
    ] as const) {
      expect(await patch(body)).toEqual([400, { error }]);
    }
  });
});
