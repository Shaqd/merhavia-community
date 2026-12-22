import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { unstable_readConfig } from 'wrangler';
import { APPS } from '../packages/auth/src/apps.ts';

// The community's address, and each app's path on it, are written in several files that can't import
// from each other. If they disagree, links between apps break or an app is served at the wrong place.
const ADDRESS = 'merhavia.tomoni.co.il';
const DOMAIN = 'tomoni.co.il';

const root = join(import.meta.dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const config = (app: string) => unstable_readConfig({ config: join(root, `apps/${app}/wrangler.jsonc`) });

it('has the landing page at the domain itself', () => {
  expect(config('landing').routes).toEqual([
    { pattern: DOMAIN, custom_domain: true },
    { pattern: `www.${DOMAIN}`, custom_domain: true },
  ]);
});

describe("the community's address", () => {
  it('is the hub, which signs people in and emails them from the same domain', () => {
    expect(config('hub').routes).toEqual([{ pattern: ADDRESS, custom_domain: true }]);
    expect(config('hub').vars.MAIL_FROM).toMatch(/^[^<>]+ <[^@<>]+@tomoni\.co\.il>$/);
    expect(read('apps/hub/scripts/create-admin.ts')).toContain(`'https://${ADDRESS}'`);
  });

  const { hub, ...others } = APPS;
  it.each(Object.entries(others))('has %s at its path', (app, { path }) => {
    expect(hub.path).toBe('/');
    expect(config(app).routes).toEqual([{ pattern: `${ADDRESS}${path}*`, zone_name: DOMAIN }]);
    expect(config(app).assets).toMatchObject({ base_path: path, run_worker_first: [`${path}/api/*`] });
    expect(read(`apps/${app}/vite.config.ts`)).toContain(`base: '${path}/'`);
    expect(read('apps/hub/vite.config.ts')).toContain(`'${path}': {`);
  });
});
