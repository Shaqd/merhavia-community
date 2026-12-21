import { useState } from 'react';
import { api, type User } from './api';

const APP_NAMES: Record<string, string> = { hub: 'Community hub', bbq: 'BBQ' };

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
    <section className="mx-auto mt-6 flex max-w-sm flex-col gap-4 rounded-lg border border-stone-200 bg-white p-5">
      <div>
        <h2 className="text-xl font-semibold">
          Hi, <bdi>{user.displayName}</bdi>
        </h2>
        <p className="mt-1 text-sm text-stone-600">
          <bdi>{user.phone}</bdi> · <bdi>{user.email}</bdi>
        </p>
      </div>

      <div>
        <h3 className="text-sm font-medium text-stone-700">Your apps</h3>
        {user.memberships.length === 0 ? (
          <p className="mt-1 text-sm text-stone-600">None yet. An admin can give you access.</p>
        ) : (
          <ul className="mt-1 list-disc ps-5 text-sm">
            {user.memberships.map((m) => (
              <li key={m.app}>
                {APP_NAMES[m.app] ?? m.app}
                {m.role === 'admin' && <span className="text-stone-500"> (admin)</span>}
              </li>
            ))}
          </ul>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          Couldn't sign out. Try again.
        </p>
      )}
      <button
        type="button"
        onClick={signOut}
        disabled={busy}
        className="self-start rounded border border-stone-300 px-4 py-2 text-sm disabled:opacity-60"
      >
        {busy ? 'Signing out…' : 'Sign out'}
      </button>
    </section>
  );
}
