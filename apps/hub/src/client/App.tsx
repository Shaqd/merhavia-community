import { roleIn } from '@merhavia/auth';
import { AppHeader } from '@merhavia/ui';
import { useEffect, useState } from 'react';
import { api, type User } from './api';
import { Home } from './Home';
import { LinkPage } from './LinkPage';
import { People } from './People';
import { SignIn } from './SignIn';
import { CARD, navigate, PageLink, useHash, usePath } from './ui';

type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'signed-out' } | { kind: 'signed-in'; user: User };

// Pages: / (home, or sign-in), /admin (people, hub admins only), /link#<token> (one-time links).
export function App() {
  const path = usePath();
  const hash = useHash();
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    api.session().then((result) => {
      if (result.ok) setState({ kind: 'signed-in', user: result.data.user });
      else setState({ kind: result.error === 'signed-out' ? 'signed-out' : 'error' });
    });
  }, []);

  const signedIn = (user: User) => setState({ kind: 'signed-in', user });

  return (
    <>
      <AppHeader title="Merhavia Community" />
      <main className="p-4">
        {path === '/link' ? (
          // Keyed by the token, so opening another link in this tab starts afresh.
          <LinkPage
            key={hash}
            token={hash.slice(1)}
            onSignedIn={(user) => {
              signedIn(user);
              // Replace the history entry, so the spent token doesn't linger in Back or the address bar.
              navigate('/', { replace: true });
            }}
          />
        ) : (
          <>
            {state.kind === 'loading' && <p className="text-sm text-stone-500">Loading…</p>}
            {state.kind === 'error' && (
              <p role="alert" className="text-sm text-red-700">
                Can't reach the server. Reload the page to try again.
              </p>
            )}
            {state.kind === 'signed-out' && <SignIn onSignedIn={signedIn} />}
            {state.kind === 'signed-in' && (
              <SignedInPage path={path} user={state.user} onSignedOut={() => setState({ kind: 'signed-out' })} />
            )}
          </>
        )}
      </main>
    </>
  );
}

function SignedInPage({ path, user, onSignedOut }: { path: string; user: User; onSignedOut: () => void }) {
  if (path === '/') return <Home user={user} onSignedOut={onSignedOut} />;
  if (path === '/admin' && roleIn(user, 'hub') === 'admin') return <People me={user} />;
  return (
    <section className={CARD}>
      <p className="text-sm text-stone-700">
        {path === '/admin' ? 'Only hub admins can manage people.' : "There's no page here."}
      </p>
      <PageLink to="/" className="mt-3 inline-block text-sm underline">
        Go to the home page
      </PageLink>
    </section>
  );
}
