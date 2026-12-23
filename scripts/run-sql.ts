// Runs SQL on the shared database for the apps' command-line scripts, through wrangler. Wrangler must be
// signed in to the Cloudflare account, which is what keeps those scripts safe.

import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

type Rows = Record<string, unknown>[];

/**
 * Runs the statements and returns the rows of each. `appDir` is the app whose wrangler.jsonc is used.
 * Without `remote` it uses the local development database. If wrangler fails, it says why and exits.
 */
export function runSql(sql: string, { appDir, remote }: { appDir: string; remote: boolean }): Rows[] {
  const target = remote ? ['--remote'] : ['--local', '--persist-to', join(import.meta.dirname, '../.wrangler/state')];
  const result = spawnSync('npx', ['wrangler', 'd1', 'execute', 'DB', ...target, '--json', '--command', sql], {
    cwd: appDir,
    stdio: ['inherit', 'pipe', 'inherit'],
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    console.error(result.stdout);
    console.error('\nWrangler failed: see its message above. Running this again once it is fixed is safe.');
    process.exit(result.status ?? 1);
  }
  return (JSON.parse(result.stdout) as { results: Rows }[]).map(({ results }) => results);
}
