import type { Role } from './session';

/**
 * The apps on the domain, keyed by the id hub_app_memberships uses, with the roles each one gives.
 * In the hub only 'admin' means something: admins manage people. Everyone signed in can open it.
 */
export const APPS = {
  hub: { name: 'Community hub', roles: ['admin'] },
  bbq: { name: 'BBQ', roles: ['member', 'admin'] },
} as const satisfies Record<string, { name: string; roles: readonly Role[] }>;

export type AppId = keyof typeof APPS;

export function isAppId(value: string): value is AppId {
  return Object.hasOwn(APPS, value);
}
