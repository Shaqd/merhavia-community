import { APPS, appAt, type AppId } from '@merhavia/auth';

/**
 * The app page that sent someone to the hub to sign in (`/?next=<url>`), if it is a page of one of
 * the other apps. Any other address is ignored, so the hub can't be used to bounce people to a
 * site that isn't ours (an "open redirect"). Under `npm run dev` only the apps' local addresses
 * count, and in production only their deployed ones.
 */
export function nextPage(search: string): { url: string; appName: string } | null {
  const url = new URLSearchParams(search).get('next');
  if (url === null) return null;
  const app: AppId | null = appAt(url, import.meta.env.DEV);
  return app === null || app === 'hub' ? null : { url: new URL(url).href, appName: APPS[app].name };
}
