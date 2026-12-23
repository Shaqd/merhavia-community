import { APPS, isAppId, roleIn } from '@merhavia/auth';
import { CARD, ErrorText, LINK, PageLink, PRIMARY, SECONDARY, TITLE } from '@merhavia/ui';
import { useState } from 'react';
import { api, type User } from './api';
import { formatPhone } from './ui';

export function Home({ user, onSignedOut }: { user: User; onSignedOut: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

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
      </div>

      <div>
        <h3 className="text-sm font-medium">Your apps</h3>
        {user.memberships.length === 0 ? (
          <p className="mt-1 text-sm text-soft">None yet. An admin can give you access.</p>
        ) : (
          <ul className="mt-1 list-disc ps-5 text-sm">
            {user.memberships.map((m) => {
              const app = isAppId(m.app) ? m.app : null;
              const name = app ? APPS[app].name : m.app;
              return (
                <li key={m.app}>
                  {/* Each app but this one is a link. */}
                  {app && app !== 'hub' ? (
                    <a href={APPS[app].path} className={LINK}>
                      {name}
                    </a>
                  ) : (
                    name
                  )}
                  {m.role === 'admin' && <span className="text-soft"> (admin)</span>}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {roleIn(user, 'hub') === 'admin' && (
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
