// SQL for one-time links (migration 0003). Timestamps are passed in, as in sign-in/repository.ts.

import type { UserStatus } from '../sign-in/repository';

export type LinkPurpose = 'invite' | 'sign_in';

export type LinkRow = {
  id: number;
  userId: number;
  purpose: LinkPurpose;
  expiresAt: string;
  usedAt: string | null;
  /** 1 if no newer link of the same purpose was made for this person since. */
  isNewest: 0 | 1;
  displayName: string;
  status: UserStatus;
  email: string | null;
};

export async function insertLink(
  db: D1Database,
  link: { userId: number; purpose: LinkPurpose; tokenHash: string; createdBy: number | null; createdAt: string; expiresAt: string },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO hub_one_time_links (user_id, purpose, token_hash, created_by, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(link.userId, link.purpose, link.tokenHash, link.createdBy, link.createdAt, link.expiresAt)
    .run();
}

/** The link with this token hash, with its person. */
export async function findLink(db: D1Database, tokenHash: string): Promise<LinkRow | null> {
  return db
    .prepare(
      `SELECT l.id, l.user_id AS userId, l.purpose, l.expires_at AS expiresAt, l.used_at AS usedAt,
              l.id = (SELECT MAX(n.id) FROM hub_one_time_links n WHERE n.user_id = l.user_id AND n.purpose = l.purpose)
                AS isNewest,
              u.display_name AS displayName, u.status, u.email
         FROM hub_one_time_links l JOIN hub_users u ON u.id = l.user_id
        WHERE l.token_hash = ?`,
    )
    .bind(tokenHash)
    .first<LinkRow>();
}

/** Marks a link used. False if it already was, so a link can never be used twice. */
export async function markLinkUsed(db: D1Database, linkId: number, usedAt: string): Promise<boolean> {
  const result = await db
    .prepare('UPDATE hub_one_time_links SET used_at = ? WHERE id = ? AND used_at IS NULL')
    .bind(usedAt, linkId)
    .run();
  return result.meta.changes === 1;
}

/** An invited person confirmed their email: they become active. False if they weren't invited. */
export async function activateInvitedUser(db: D1Database, userId: number, email: string): Promise<boolean> {
  const result = await db
    .prepare("UPDATE hub_users SET email = ?, status = 'active' WHERE id = ? AND status = 'invited'")
    .bind(email, userId)
    .run();
  return result.meta.changes === 1;
}
