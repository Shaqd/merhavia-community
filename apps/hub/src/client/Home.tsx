import { APPS, appUrl, isAppId, roleIn } from '@merhavia/auth';
import { useState } from 'react';
import { api, type User } from './api';
import { CARD, formatPhone, PageLink, PRIMARY, SECONDARY } from './ui';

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
        <h2 className="text-xl font-semibold">
          Hi, <bdi>{user.displayName}</bdi>
        </h2>
        <p className="mt-1 text-sm text-stone-600">
          <bdi>{formatPhone(user.phone)}</bdi> · <bdi>{user.email}</bdi>
        </p>
      </div>

      <div>
        <h3 className="text-sm font-medium text-stone-700">Your apps</h3>
        {user.memberships.length === 0 ? (
          <p className="mt-1 text-sm text-stone-600">None yet. An admin can give you access.</p>
        ) : (
          <ul className="mt-1 list-disc ps-5 text-sm">
            {user.memberships.map((m) => {
              const app = isAppId(m.app) ? m.app : null;
              const name = app ? APPS[app].name : m.app;
              return (
                <li key={m.app}>
                  {/* Each app but this one is a link, to its local address under npm run dev. */}
                  {app && app !== 'hub' ? (
                    <a href={appUrl(app, import.meta.env.DEV)} className="underline">
                      {name}
                    </a>
                  ) : (
                    name
                  )}
                  {m.role === 'admin' && <span className="text-stone-500"> (admin)</span>}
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

      {error && (
        <p role="alert" className="text-sm text-red-700">
          Couldn't sign out. Try again.
        </p>
      )}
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
