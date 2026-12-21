import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { expect, it } from 'vitest';

// Apps' command-line scripts run directly under Node, which loads .ts files only when every import
// names its file in full. Run without arguments, a script loads everything it imports and stops at
// its usage message, before touching any database.
it('create-admin loads under Node and explains its usage', () => {
  const script = join(import.meta.dirname, '../apps/hub/scripts/create-admin.ts');
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  expect(result.stderr).toContain('Usage: npm run admin:create');
  expect(result.status).toBe(1);
});
