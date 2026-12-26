import { APPS, type AppId } from '@merhavia/auth';

/** A page of one of the apps other than the hub. */
export type AppPage = { path: string; app: AppId };

/** Where to send someone once they are signed in: `/?next=/events/12`, or the same on a one-time link. */
export function nextPage(search: string, origin: string): AppPage | null {
  const next = new URLSearchParams(search).get('next');
  return next === null ? null : appPage(next, origin);
}

/** The address of a one-time link, which leads on to `next` if there is one. */
export function linkUrl(token: string, next: AppPage | null, origin: string): string {
  return `${origin}/link${next ? `?next=${encodeURIComponent(next.path)}` : ''}#${token}`;
}

/**
 * The page at this address, if it is a page of one of the other apps here. Anything else is ignored, so
 * the hub can't be used to bounce people to a site that isn't ours (an "open redirect"). `origin` is the
 * hub's own.
 */
export function appPage(address: string, origin: string): AppPage | null {
  let url: URL;
  try {
    url = new URL(address, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  const app = appAt(url.pathname);
  // Only the path is passed on, never the address as given, so it can't lead off this origin.
  return app === null ? null : { path: url.pathname + url.search + url.hash, app };
}

/** The app other than the hub that serves this path, or null: the hub serves everything else. */
function appAt(pathname: string): AppId | null {
  const isUnder = (path: string) => pathname === path || pathname.startsWith(`${path}/`);
  return (Object.keys(APPS) as AppId[]).find((app) => app !== 'hub' && isUnder(APPS[app].path)) ?? null;
}
