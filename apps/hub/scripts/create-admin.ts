// Makes someone a system admin and prints a one-time sign-in link for them (docs/DEPLOY.md).
//
// The first admin can't be invited, since nobody can invite them. The link needs no email, so this
// works even when email doesn't. It is also the way back in if every admin is locked out. It needs
// Wrangler signed in to the Cloudflare account, which is what keeps it safe.
//
//   npm run admin:create -- --name "דנה לוי" --phone 050-123-4567 --email dana@example.com [--remote]
//
// Without --remote it writes to the local development database.

import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { normalizeName } from '../../../packages/auth/src/name.ts';
import { normalizePhone } from '../../../packages/auth/src/phone.ts';
import { isoSeconds } from '../../../packages/auth/src/time.ts';
import { hashToken, newSessionToken } from '../../../packages/auth/src/tokens.ts';
import { runSql } from '../../../scripts/run-sql.ts';
import { normalizeEmail } from '../src/worker/email-address.ts';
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

runSql(sql, { appDir: join(import.meta.dirname, '..'), remote: values.remote });

const hub = values['hub-url'] ?? (values.remote ? DEPLOYED_HUB : LOCAL_HUB);
console.log(`
${displayName} (${phone}) is now a system admin${values.remote ? ' on the deployed hub' : ' locally'}.
One-time sign-in link, valid for ${LINK_TTL_HOURS} hours:

  ${hub}/link#${token}

Anyone who has this link can sign in as ${displayName} once. Open it yourself; don't forward it.`);
