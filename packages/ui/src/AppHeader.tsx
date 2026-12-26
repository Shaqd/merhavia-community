import { APPS, type AppId } from '@merhavia/auth';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { apiCaller } from './api';
import { ErrorText } from './messages';
import { PageLink } from './navigation';
import { commonTexts } from './texts';

const TEXTS = commonTexts.menu;

/** Null before anyone is signed in. */
type Person = { displayName: string; isSystemAdmin: boolean } | null;

/**
 * The top of every page, the same in every app: the way to the app's main page, and the person's name with
 * their account, a system admin's tools and sign-out under it.
 */
export function AppHeader({ app, person }: { app: AppId; person: Person }) {
  return (
    <header className="flex min-h-14 items-center justify-between gap-3 bg-ink px-4 text-panel [--ring:var(--color-panel)]">
      <PageLink to={APPS[app].path} className="inline-flex min-h-11 items-center text-lg font-semibold hover:underline">
        {app === 'hub' ? commonTexts.community : commonTexts.apps[app]}
      </PageLink>
      {person && (
        <Menu label={person.displayName}>
          {/* Plain links, as they lead to another app from one of the two. */}
          <MenuLink to={APPS.hub.path}>{TEXTS.account}</MenuLink>
          {person.isSystemAdmin && (
            <>
              <MenuLink to={`${APPS.hub.path}admin`}>{TEXTS.people}</MenuLink>
              <MenuLink to={`${APPS.events.path}/templates`}>{TEXTS.commonTemplates}</MenuLink>
            </>
          )}
          <SignOut />
        </Menu>
      )}
    </header>
  );
}

const MENU_ITEM = 'flex min-h-11 w-full items-center px-4 text-start not-disabled:hover:bg-faint not-disabled:active:bg-line';

function MenuLink({ to, children }: { to: string; children: string }) {
  return (
    <a href={to} className={MENU_ITEM}>
      {children}
    </a>
  );
}

/** A list that opens under a label, and closes when the person turns to anything else. */
function Menu({ label, children }: { label: string; children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function close(event: Event) {
      const details = menu.current;
      if (!details?.open) return;
      const isInside = event.target instanceof Node && details.contains(event.target);
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !isInside) details.open = false;
    }
    const events = ['pointerdown', 'focusin', 'keydown'];
    events.forEach((name) => document.addEventListener(name, close));
    return () => events.forEach((name) => document.removeEventListener(name, close));
  }, []);

  return (
    <details ref={menu} className="relative min-w-0">
      <summary className="flex min-h-11 list-none items-center gap-1 hover:underline [&::-webkit-details-marker]:hidden">
        <bdi className="truncate">{label}</bdi>
        <span aria-hidden>▾</span>
      </summary>
      <div className="absolute end-0 top-full z-10 mt-1 w-56 overflow-hidden rounded-lg border border-line bg-panel py-1 text-ink shadow-lg [--ring:var(--color-ink)]">
        {children}
      </div>
    </details>
  );
}

/** Signs out of every app on this device: they share the hub's session. */
function SignOut() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setBusy(true);
    setFailed(false);
    const result = await apiCaller(`${APPS.hub.path}api`)('DELETE', '/session');
    // A full load, so nothing the person saw stays in the page.
    if (result.ok) return location.assign(APPS.hub.path);
    setBusy(false);
    setFailed(true);
  }

  return (
    <>
      <button type="button" disabled={busy} onClick={signOut} className={MENU_ITEM}>
        {busy ? TEXTS.signingOut : TEXTS.signOut}
      </button>
      <ErrorText text={failed ? TEXTS.signOutFailed : null} className="px-4 pb-2" />
    </>
  );
}
