// Makes someone an app admin of the Events app: they edit the common templates, and can do everything a
// community admin can (docs/DESIGN.md §6). They must already be in the community.
//
//   npm run app-admin:add -- --phone 050-123-4567 [--remote]
//
// Without --remote it writes to the local development database.

import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { normalizePhone } from '../../../packages/auth/src/phone.ts';
import { runSql } from '../../../scripts/run-sql.ts';
import { addAppAdminSql } from './add-app-admin-sql.ts';

const { values } = parseArgs({
  options: {
    phone: { type: 'string' },
    remote: { type: 'boolean', default: false },
  },
});

const phone = normalizePhone(values.phone ?? '');
if (phone === null) {
  console.error('Usage: npm run app-admin:add -- --phone 050-123-4567 [--remote]');
  if (values.phone !== undefined) console.error("The phone number isn't an Israeli mobile number: 05X and 7 more digits.");
  process.exit(1);
}

const [, people] = runSql(addAppAdminSql(phone).join('\n'), { appDir: join(import.meta.dirname, '..'), remote: values.remote });
const person = people?.[0];
const where = values.remote ? 'the deployed database' : 'the local database';
if (person === undefined) {
  console.error(`Nobody in ${where} has the phone number ${phone}. Add them on the hub's People page first.`);
  process.exit(1);
}
console.log(`${person.name} (${phone}) is now an app admin of Events in ${where}.`);
if (person.role === null) {
  console.log("They can't open Events yet: give them access to it on the hub's People page.");
}
