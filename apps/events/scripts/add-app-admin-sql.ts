// The SQL that scripts/add-app-admin.ts runs, kept apart so tests can run it against a real D1
// database. No imports: Node runs the script directly.

/**
 * Makes the person with this phone number (E.164) an app admin, then reads back their name and their
 * role in the Events app. That second statement returns no row if nobody has the number.
 */
export function addAppAdminSql(phone: string): [insert: string, select: string] {
  if (!/^\+\d+$/.test(phone)) throw new Error('Not an E.164 phone number'); // so it can't break out of the quotes
  return [
    `INSERT INTO events_app_admins (user_id) SELECT id FROM hub_users WHERE phone = '${phone}' ON CONFLICT (user_id) DO NOTHING;`,
    `SELECT u.display_name AS name, m.role FROM hub_users u LEFT JOIN hub_app_memberships m ON m.user_id = u.id AND m.app = 'events' WHERE u.phone = '${phone}';`,
  ];
}
