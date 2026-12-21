// SQL for sign-in. Timestamps are passed in (isoSeconds), never read from the database clock, so
// tests can move time and every comparison uses the same text format.

export type UserStatus = 'invited' | 'active' | 'disabled';
export type CodePurpose = 'sign_in' | 'confirm_email';

export type UserRow = {
  id: number;
  displayName: string;
  phone: string;
  email: string | null;
  status: UserStatus;
};

export type CodeRow = {
  id: number;
  email: string;
  codeHash: string;
  attempts: number;
  expiresAt: string;
  usedAt: string | null;
};

export async function findUserByPhone(db: D1Database, phone: string): Promise<UserRow | null> {
  return db
    .prepare('SELECT id, display_name AS displayName, phone, email, status FROM hub_users WHERE phone = ?')
    .bind(phone)
    .first<UserRow>();
}

/** Codes sent since `since`: to one person when `userId` is given, otherwise to anyone. */
export async function countCodesSince(db: D1Database, since: string, userId?: number): Promise<number> {
  const row =
    userId === undefined
      ? await db.prepare('SELECT COUNT(*) AS n FROM hub_login_codes WHERE created_at >= ?').bind(since).first<{ n: number }>()
      : await db
          .prepare('SELECT COUNT(*) AS n FROM hub_login_codes WHERE user_id = ? AND created_at >= ?')
          .bind(userId, since)
          .first<{ n: number }>();
  return row?.n ?? 0;
}

export async function insertCode(
  db: D1Database,
  code: { userId: number; purpose: CodePurpose; email: string; codeHash: string; createdAt: string; expiresAt: string },
): Promise<number> {
  const result = await db
    .prepare(
      `INSERT INTO hub_login_codes (user_id, purpose, email, code_hash, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(code.userId, code.purpose, code.email, code.codeHash, code.createdAt, code.expiresAt)
    .run();
  return result.meta.last_row_id;
}

/** A person's most recent code for a purpose. Older codes no longer count once a new one is sent. */
export async function latestCode(db: D1Database, userId: number, purpose: CodePurpose): Promise<CodeRow | null> {
  return db
    .prepare(
      `SELECT id, email, code_hash AS codeHash, attempts, expires_at AS expiresAt, used_at AS usedAt
         FROM hub_login_codes WHERE user_id = ? AND purpose = ?
        ORDER BY created_at DESC, id DESC LIMIT 1`,
    )
    .bind(userId, purpose)
    .first<CodeRow>();
}

/**
 * Counts one guess against a code, in a single statement so parallel guesses can't exceed the
 * limit. Returns the new number of attempts, or null when the limit was already reached.
 */
export async function recordAttempt(db: D1Database, codeId: number, maxAttempts: number): Promise<number | null> {
  const row = await db
    .prepare('UPDATE hub_login_codes SET attempts = attempts + 1 WHERE id = ? AND attempts < ? RETURNING attempts')
    .bind(codeId, maxAttempts)
    .first<{ attempts: number }>();
  return row?.attempts ?? null;
}

/** Marks a code used. False if it already was, so one code can never sign in twice. */
export async function markCodeUsed(db: D1Database, codeId: number, usedAt: string): Promise<boolean> {
  const result = await db
    .prepare('UPDATE hub_login_codes SET used_at = ? WHERE id = ? AND used_at IS NULL')
    .bind(usedAt, codeId)
    .run();
  return result.meta.changes === 1;
}

export async function insertSession(
  db: D1Database,
  session: { tokenHash: string; userId: number; createdAt: string; expiresAt: string },
): Promise<void> {
  await db
    .prepare('INSERT INTO hub_sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(session.tokenHash, session.userId, session.createdAt, session.expiresAt)
    .run();
}

export async function deleteSession(db: D1Database, tokenHash: string): Promise<void> {
  await db.prepare('DELETE FROM hub_sessions WHERE token_hash = ?').bind(tokenHash).run();
}
