import type { Role } from './session';

/**
 * The apps on the domain, keyed by the id hub_app_memberships uses, with the roles each one gives
 * and where each one runs. In the hub only 'admin' means something: admins manage people. Everyone
 * signed in can open it.
 *
 * The addresses change when the workers.dev subdomain changes or the community's own domain is
 * bought (docs/DEPLOY.md); `devUrl` is the app's `npm run dev` port, set in its vite.config.ts.
 */
export const APPS = {
  hub: {
    name: 'Community hub',
    roles: ['admin'],
    url: 'https://merhavia-hub.dahan-eldad.workers.dev',
    devUrl: 'http://localhost:5173',
  },
  bbq: {
    name: 'BBQ',
    roles: ['member', 'admin'],
    url: 'https://merhavia-bbq.dahan-eldad.workers.dev',
    devUrl: 'http://localhost:5174',
  },
} as const satisfies Record<string, { name: string; roles: readonly Role[]; url: string; devUrl: string }>;

export type AppId = keyof typeof APPS;

export function isAppId(value: string): value is AppId {
  return Object.hasOwn(APPS, value);
}

/** Where an app runs: its deployed address, or its local one under `npm run dev`. */
export function appUrl(app: AppId, dev: boolean): string {
  return dev ? APPS[app].devUrl : APPS[app].url;
}

/**
 * The app that `url` is a page of, or null. The hub uses it to send people back to the app that
 * asked them to sign in (`?next=`). Anything not on an app (another site, another scheme, a
 * lookalike host) gives null, so `?next=` can't bounce people to a phishing page.
 */
export function appAt(url: string, dev: boolean): AppId | null {
  let origin: string;
  try {
    origin = new URL(url).origin;
  } catch {
    return null;
  }
  return (Object.keys(APPS) as AppId[]).find((app) => appUrl(app, dev) === origin) ?? null;
}
