import { hashToken, newSessionToken } from '@merhavia/auth';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { createAdminSql } from '../scripts/create-admin-sql';
import { call, count, resetDatabase, YOSSI } from './helpers';

// The SQL that `npm run admin:create` runs, run here against a real D1 database.

beforeEach(resetDatabase);

/** Runs the script's SQL for this person and returns the sign-in link's token. */
async function createAdmin(person: { displayName: string; phone: string; email: string }): Promise<string> {
  const token = newSessionToken();
  const sql = createAdminSql({
    ...person,
    tokenHash: await hashToken(token),
    createdAt: '2026-12-21T10:00:00Z',
    expiresAt: '2026-12-22T10:00:00Z',
  });
  await env.DB.exec(sql);
  return token;
}

const signInWith = (token: string) => call('POST', '/links/sign-in', { body: { token } });

describe('create-admin', () => {
  it('makes a new person an active system admin whose link signs them in once', async () => {
    const token = await createAdmin({ displayName: 'אלון', phone: '+972504444444', email: 'alon@example.com' });

    const res = await signInWith(token);
    expect(res.status).toBe(200);
    expect((await res.json<{ user: unknown }>()).user).toMatchObject({
      displayName: 'אלון',
      email: 'alon@example.com',
      memberships: [{ app: 'hub', role: 'admin' }],
    });
    expect((await signInWith(token)).status).toBe(410);
    expect(await count('SELECT COUNT(*) AS n FROM hub_one_time_links WHERE created_by IS NULL')).toBe(1);
  });

  it('restores an existing person, keeps their other access, and replaces their older link', async () => {
    await env.DB.prepare("UPDATE hub_users SET status = 'disabled' WHERE id = ?").bind(YOSSI).run();
    const yossi = { displayName: 'יוסי כהן', phone: '+972502222222', email: 'yossi.new@example.com' };
    const older = await createAdmin(yossi);
    const newer = await createAdmin(yossi);

    expect((await signInWith(older)).status).toBe(410);
    const res = await signInWith(newer);
    expect((await res.json<{ user: unknown }>()).user).toMatchObject({
      id: YOSSI,
      email: 'yossi.new@example.com',
      memberships: [
        { app: 'events', role: 'member' },
        { app: 'hub', role: 'admin' },
      ],
    });
    expect(await count('SELECT COUNT(*) AS n FROM hub_users')).toBe(3);
  });

  it('stores quotes in names as typed, never as SQL', async () => {
    const displayName = "O'Neil'); DELETE FROM hub_users; --";
    const token = await createAdmin({ displayName, phone: '+972504444444', email: "o'neil@example.com" });
    expect((await (await signInWith(token)).json<{ user: unknown }>()).user).toMatchObject({ displayName, email: "o'neil@example.com" });
    expect(await count('SELECT COUNT(*) AS n FROM hub_users')).toBe(4);
  });
});
