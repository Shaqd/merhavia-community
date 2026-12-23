// Makes someone a hub admin and prints a one-time sign-in link for them (docs/DEPLOY.md).
//
// The first admin can't be invited, since nobody can invite them. The link needs no email, so this
// works even when email doesn't. It is also the way back in if every admin is locked out. It needs
// Wrangler signed in to the Cloudflare account, which is what keeps it safe.
//
//   npm run admin:create -- --name "דנה לוי" --phone 050-123-4567 --email dana@example.com [--remote]
//
// Without --remote it writes to the local development database.

import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { normalizeName } from '../../../packages/auth/src/name.ts';
import { isoSeconds } from '../../../packages/auth/src/time.ts';
import { hashToken, newSessionToken } from '../../../packages/auth/src/tokens.ts';
import { normalizeEmail, normalizePhone } from '../src/worker/fields.ts';
import { createAdminSql } from './create-admin-sql.ts';

const DEPLOYED_HUB = 'https://merhavia.tomoni.co.il'; // as in wrangler.jsonc
const LOCAL_HUB = 'http://localhost:5173';
const LINK_TTL_HOURS = 24; // as SIGN_IN_LINK_TTL_HOURS in src/worker/links/service.ts

const { values } = parseArgs({
  options: {
    name: { type: 'string' },
    phone: { type: 'string' },
    email: { type: 'string' },
    remote: { type: 'boolean', default: false },
    'hub-url': { type: 'string' },
  },
});

const displayName = normalizeName(values.name);
const phone = normalizePhone(values.phone ?? '');
const email = normalizeEmail(values.email ?? '');
if (displayName === null || phone === null || email === null) {
  console.error('Usage: npm run admin:create -- --name "Full name" --phone 050-123-4567 --email you@example.com [--remote]');
  if (values.name !== undefined && displayName === null) console.error('The name is empty or too long.');
  if (values.phone !== undefined && phone === null) console.error("The phone number isn't an Israeli mobile number: 05X and 7 more digits.");
  if (values.email !== undefined && email === null) console.error("The email address isn't valid.");
  process.exit(1);
}

// The same token shape and hash the Worker uses for links and sessions.
const token = newSessionToken();
const now = new Date();
const sql = createAdminSql({
  displayName,
  phone,
  email,
  tokenHash: await hashToken(token),
  createdAt: isoSeconds(now),
  expiresAt: isoSeconds(new Date(now.getTime() + LINK_TTL_HOURS * 3_600_000)),
});

const hubDir = join(import.meta.dirname, '..');
const target = values.remote ? ['--remote'] : ['--local', '--persist-to', join(hubDir, '../../.wrangler/state')];
// Wrangler's own output is a table of empty results; it is shown only if something goes wrong.
const result = spawnSync('npx', ['wrangler', 'd1', 'execute', 'DB', ...target, '--command', sql], {
  cwd: hubDir,
  stdio: ['inherit', 'pipe', 'inherit'],
  encoding: 'utf8',
});
if (result.status !== 0) {
  console.error(result.stdout);
  console.error('\nWrangler failed: see its message above. Running this again once it is fixed is safe.');
  process.exit(result.status ?? 1);
}

const hub = values['hub-url'] ?? (values.remote ? DEPLOYED_HUB : LOCAL_HUB);
console.log(`
${displayName} (${phone}) is now a hub admin${values.remote ? ' on the deployed hub' : ' locally'}.
One-time sign-in link, valid for ${LINK_TTL_HOURS} hours:

  ${hub}/link#${token}

Anyone who has this link can sign in as ${displayName} once. Open it yourself; don't forward it.`);
