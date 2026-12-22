import { APPS, type AppId } from '@merhavia/auth';

/**
 * The app page that sent someone to the hub to sign in (`/?next=/events/12`), if it is a page of
 * one of the other apps here. Anything else is ignored, so the hub can't be used to bounce people
 * to a site that isn't ours (an "open redirect"). `origin` is the hub's own.
 */
export function nextPage(search: string, origin: string): { path: string; appName: string } | null {
  const next = new URLSearchParams(search).get('next');
  if (next === null) return null;
  let url: URL;
  try {
    url = new URL(next, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  const app = appAt(url.pathname);
  // Only the path is passed on, never the address as given, so it can't lead off this origin.
  return app === null ? null : { path: url.pathname + url.search + url.hash, appName: APPS[app].name };
}

/** The app other than the hub that serves this path, or null: the hub serves everything else. */
function appAt(pathname: string): AppId | null {
  const isUnder = (path: string) => pathname === path || pathname.startsWith(`${path}/`);
  return (Object.keys(APPS) as AppId[]).find((app) => app !== 'hub' && isUnder(APPS[app].path)) ?? null;
}
