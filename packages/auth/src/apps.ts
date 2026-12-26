import type { Role } from './session';

/**
 * The apps, keyed by the id hub_app_memberships uses, with the roles each one gives and the path it
 * lives under. In the hub only 'admin' means something: a system admin (isSystemAdmin). Everyone
 * signed in can open it. The names people see are in packages/ui (commonTexts.apps).
 *
 * A community has one address, such as merhavia.tomoni.co.il, and every app is a path on it, so
 * links between apps are plain paths. `path` is also in the app's wrangler.jsonc and vite.config.ts
 * (scripts/domain.test.ts checks they match), and `npm run dev` serves the same paths.
 */
export const APPS = {
  hub: { roles: ['admin'], path: '/' },
  events: { roles: ['member', 'admin'], path: '/events' },
} as const satisfies Record<string, { roles: readonly Role[]; path: string }>;

export type AppId = keyof typeof APPS;

export function isAppId(value: string): value is AppId {
  return Object.hasOwn(APPS, value);
}
