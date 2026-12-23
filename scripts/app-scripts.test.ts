import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { expect, it } from 'vitest';

// Apps' command-line scripts run directly under Node, which loads .ts files only when every import
// names its file in full. Run without arguments, a script loads everything it imports and stops at
// its usage message, before touching any database.
it.each([
  ['hub/scripts/create-admin.ts', 'admin:create'],
  ['events/scripts/add-app-admin.ts', 'app-admin:add'],
])('%s loads under Node and explains its usage', (script, command) => {
  const result = spawnSync(process.execPath, [join(import.meta.dirname, '../apps', script)], { encoding: 'utf8' });
  expect(result.stderr).toContain(`Usage: npm run ${command}`);
  expect(result.status).toBe(1);
});
