import { APPS } from '@merhavia/auth';
import { AppHeader } from '@merhavia/ui';
import { useEffect, useState } from 'react';

// Everyone signs in on the hub, whose cookie this app sees too (docs/DESIGN.md §5). This
// page asks the Worker who is signed in, and sends people without a session to the hub's sign-in,
// which brings them back here afterwards.

type Me = { user: { id: number; displayName: string }; role: 'member' | 'admin' };
type Health = { app: string; tables: { hub_users: number; events_events: number } };
type State =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'signed-out' }
  | { kind: 'no-access'; displayName: string }
  | { kind: 'signed-in'; me: Me };

const HUB = APPS.hub.path;
const API = `${APPS.events.path}/api`;
const CARD = 'mx-auto mt-6 flex max-w-sm flex-col gap-3 rounded-lg border border-stone-200 bg-white p-5';
const PRIMARY = 'rounded bg-stone-900 px-4 py-2 text-center font-medium text-white';

export function App() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    fetch(`${API}/me`)
      .then(async (res) => {
        const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (res.ok) return setState({ kind: 'signed-in', me: body as Me });
        if (res.status === 401) return setState({ kind: 'signed-out' });
        if (res.status === 403) return setState({ kind: 'no-access', displayName: String(body.displayName ?? '') });
        setState({ kind: 'error' });
      })
      .catch(() => setState({ kind: 'error' }));
  }, []);

  return (
    <>
      <AppHeader title="Events" />
      <main className="p-4">
        {state.kind === 'loading' && <p className="text-sm text-stone-500">Loading…</p>}
        {state.kind === 'error' && (
          <p role="alert" className="text-sm text-red-700">
            Can't reach the server. Reload the page to try again.
          </p>
        )}
        {state.kind === 'signed-out' && (
          <section className={CARD}>
            <h2 className="text-xl font-semibold">Sign in</h2>
            <p className="text-sm text-stone-700">
              You sign in once on the community hub, with your phone number, and it brings you back here.
            </p>
            {/* A button, not an automatic redirect: if the cookie ever failed to reach this app,
                sending people to the hub and back would otherwise loop forever. */}
            <a href={`${HUB}?next=${encodeURIComponent(location.pathname + location.search + location.hash)}`} className={PRIMARY}>
              Sign in
            </a>
          </section>
        )}
        {state.kind === 'no-access' && (
          <section className={CARD}>
            <h2 className="text-xl font-semibold">
              Hi, <bdi>{state.displayName}</bdi>
            </h2>
            <p className="text-sm text-stone-700">
              You don't have access to Events yet. Ask an admin to add you.
            </p>
            <a href={HUB} className="text-sm underline">
              Go to the community hub
            </a>
          </section>
        )}
        {state.kind === 'signed-in' && <Home me={state.me} />}
      </main>
    </>
  );
}

function Home({ me }: { me: Me }) {
  const [health, setHealth] = useState<Health | 'error' | null>(null);

  useEffect(() => {
    fetch(`${API}/health`)
      .then((res) => (res.ok ? (res.json() as Promise<Health>) : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then(setHealth, () => setHealth('error'));
  }, []);

  return (
    <section className={CARD}>
      <h2 className="text-xl font-semibold">
        Hi, <bdi>{me.user.displayName}</bdi>
        {me.role === 'admin' && <span className="text-base font-normal text-stone-500"> (admin)</span>}
      </h2>
      <p>Under construction.</p>
      <p className="text-sm text-stone-500">{statusText(health)}</p>
      <a href={HUB} className="text-sm underline">
        Community hub
      </a>
    </section>
  );
}

function statusText(health: Health | 'error' | null): string {
  if (health === null) return 'Checking the database connection…';
  if (health === 'error') return 'No database connection.';
  return `Connected to the database · ${count(health.tables.events_events, 'event')} · ${count(health.tables.hub_users, 'user')}`;
}

function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`;
}
