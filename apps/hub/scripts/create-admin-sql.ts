// The SQL that scripts/create-admin.ts runs, kept apart so tests can run it against a real D1
// database. No imports: Node runs the script directly.

export type CreateAdminInput = {
  displayName: string;
  phone: string; // E.164
  email: string;
  tokenHash: string; // hex SHA-256 of the sign-in link's token
  createdAt: string; // ISO 8601 UTC, whole seconds
  expiresAt: string;
};

/**
 * Creates the person as an active system admin (or restores an existing one with this phone number,
 * with the given name and email) and stores a one-time sign-in link for them. One statement per
 * line, as D1's exec() expects; wrangler's --command takes them the same way.
 */
export function createAdminSql(input: CreateAdminInput): string {
  const phone = sqlString(input.phone);
  return [
    `INSERT INTO hub_users (display_name, phone, email, status) VALUES (${sqlString(input.displayName)}, ${phone}, ${sqlString(input.email)}, 'active') ON CONFLICT (phone) DO UPDATE SET display_name = excluded.display_name, email = excluded.email, status = 'active';`,
    `INSERT INTO hub_app_memberships (user_id, app, role) SELECT id, 'hub', 'admin' FROM hub_users WHERE phone = ${phone} ON CONFLICT (user_id, app) DO UPDATE SET role = 'admin';`,
    `INSERT INTO hub_one_time_links (user_id, purpose, token_hash, created_by, created_at, expires_at) SELECT id, 'sign_in', ${sqlString(input.tokenHash)}, NULL, ${sqlString(input.createdAt)}, ${sqlString(input.expiresAt)} FROM hub_users WHERE phone = ${phone};`,
  ].join('\n');
}

/** A SQL string literal: quotes doubled, so a name like O'Neil can't break out of it. */
function sqlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}
