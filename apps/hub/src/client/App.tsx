import { AppHeader } from '@merhavia/ui';
import { useEffect, useState } from 'react';
import { api, type User } from './api';
import { Home } from './Home';
import { SignIn } from './SignIn';

type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'signed-out' } | { kind: 'signed-in'; user: User };

export function App() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    api.session().then((result) => {
      if (result.ok) setState({ kind: 'signed-in', user: result.data.user });
      else setState({ kind: result.error === 'signed-out' ? 'signed-out' : 'error' });
    });
  }, []);

  return (
    <>
      <AppHeader title="Merhavia Community" />
      <main className="p-4">
        {state.kind === 'loading' && <p className="text-sm text-stone-500">Loading…</p>}
        {state.kind === 'error' && (
          <p role="alert" className="text-sm text-red-700">
            Can't reach the server. Reload the page to try again.
          </p>
        )}
        {state.kind === 'signed-out' && <SignIn onSignedIn={(user) => setState({ kind: 'signed-in', user })} />}
        {state.kind === 'signed-in' && (
          <Home user={state.user} onSignedOut={() => setState({ kind: 'signed-out' })} />
        )}
      </main>
    </>
  );
}
