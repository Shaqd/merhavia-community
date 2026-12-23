import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { addAppAdminSql } from '../scripts/add-app-admin-sql';
import { cookieFor, resetDatabase, RINA, send, YOSSI } from './helpers';

// The SQL that `npm run app-admin:add` runs, run here against a real D1 database.

beforeEach(resetDatabase);

const YOSSI_PHONE = '+972502222222';
const RINA_PHONE = '+972503333333';

/** Runs the script's SQL and returns what its last statement found. */
async function addAppAdmin(phone: string): Promise<unknown[]> {
  const [, found] = await env.DB.batch(addAppAdminSql(phone).map((sql) => env.DB.prepare(sql)));
  return found!.results;
}

describe('add-app-admin', () => {
  it('makes an Events member an app admin, who can then do what a community admin can', async () => {
    const yossi = await cookieFor(YOSSI);
    expect((await send('POST', '/spaces', yossi, { name: 'x' }))[0]).toBe(403);

    expect(await addAppAdmin(YOSSI_PHONE)).toEqual([{ name: 'יוסי כהן', role: 'member' }]);
    expect(await addAppAdmin(YOSSI_PHONE)).toEqual([{ name: 'יוסי כהן', role: 'member' }]); // again is harmless
    expect(await send('GET', '/me', yossi)).toEqual([
      200,
      { id: YOSSI, displayName: 'יוסי כהן', isAppAdmin: true, isCommunityAdmin: true },
    ]);
    expect((await send('POST', '/spaces', yossi, { name: 'x' }))[0]).toBe(201);
  });

  it("doesn't give access to the Events app, which only the hub does", async () => {
    expect(await addAppAdmin(RINA_PHONE)).toEqual([{ name: 'רינה כץ', role: null }]);
    expect((await send('GET', '/me', await cookieFor(RINA)))[0]).toBe(403);
  });

  it('finds nobody for an unknown number, and refuses anything that is not one', async () => {
    expect(await addAppAdmin('+972509999999')).toEqual([]);
    expect(() => addAppAdminSql("+972' OR 1=1 --")).toThrow();
    const { results } = await env.DB.prepare('SELECT user_id FROM events_app_admins').all();
    expect(results).toEqual([]);
  });
});
