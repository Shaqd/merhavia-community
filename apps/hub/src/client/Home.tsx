import { APPS, isSystemAdmin, roleIn, type AppId } from '@merhavia/auth';
import { Badge, CARD, ErrorText, LINK, PageLink, PRIMARY, SECONDARY, TITLE } from '@merhavia/ui';
import { useState } from 'react';
import { api, type User } from './api';
import { formatPhone } from './ui';

// Every app but this one.
const OTHER_APPS = (Object.keys(APPS) as AppId[]).filter((app) => app !== 'hub');

export function Home({ user, onSignedOut }: { user: User; onSignedOut: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const apps = OTHER_APPS.filter((app) => roleIn(user, app) !== null);

  async function signOut() {
    setBusy(true);
    setError(false);
    const result = await api.signOut();
    setBusy(false);
    if (result.ok) onSignedOut();
    else setError(true);
  }

  return (
    <section className={`${CARD} flex flex-col gap-4`}>
      <div>
        <h2 className={TITLE}>
          Hi, <bdi>{user.displayName}</bdi>
        </h2>
        <p className="mt-1 text-sm text-soft">
          <bdi>{formatPhone(user.phone)}</bdi> · <bdi>{user.email}</bdi>
        </p>
        {isSystemAdmin(user) && (
          <p className="mt-2">
            <Badge tone="strong">system admin</Badge>
          </p>
        )}
      </div>

      <div>
        <h3 className="text-sm font-medium">Your apps</h3>
        {apps.length === 0 ? (
          <p className="mt-1 text-sm text-soft">None yet. An admin can give you access.</p>
        ) : (
          <ul className="mt-1 list-disc ps-5 text-sm">
            {apps.map((app) => (
              <li key={app}>
                <a href={APPS[app].path} className={LINK}>
                  {APPS[app].name}
                </a>
                {roleIn(user, app) === 'admin' && <span className="text-soft"> (admin)</span>}
              </li>
            ))}
          </ul>
        )}
      </div>

      {isSystemAdmin(user) && (
        <PageLink to="/admin" className={`${PRIMARY} self-start`}>
          Manage people
        </PageLink>
      )}

      <ErrorText text={error ? "Couldn't sign out. Try again." : null} />
      <button
        type="button"
        onClick={signOut}
        disabled={busy}
        className={`${SECONDARY} self-start`}
      >
        {busy ? 'Signing out…' : 'Sign out'}
      </button>
    </section>
  );
}
