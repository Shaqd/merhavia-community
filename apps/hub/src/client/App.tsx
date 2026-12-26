import { isSystemAdmin } from '@merhavia/auth';
import { AppHeader, CARD, ErrorText, LINK, Loading, navigate, PageLink, usePath } from '@merhavia/ui';
import { useEffect, useState } from 'react';
import { api, type User } from './api';
import { Home } from './Home';
import { LinkPage } from './LinkPage';
import { nextPage } from './next';
import { People } from './People';
import { SignIn } from './SignIn';
import { useHash } from './ui';

type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'signed-out' } | { kind: 'signed-in'; user: User };

// Pages: / (home, or sign-in), /admin (people, system admins only), /link#<token> (one-time links).
// Another app sends people to /?next=<its path> to sign in; they go back there once signed in.
export function App() {
  const path = usePath();
  const hash = useHash();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [next] = useState(() => (location.pathname === '/' ? nextPage(location.search, location.origin) : null));
  const leaving = next !== null && state.kind === 'signed-in';

  useEffect(() => {
    // replace, not assign: Back from the app shouldn't land on this redirect again.
    if (leaving) location.replace(next.path);
  }, [leaving, next]);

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
            {state.kind === 'loading' && <Loading />}
            {state.kind === 'error' && <ErrorText text="Can't reach the server. Reload the page to try again." />}
            {state.kind === 'signed-out' && <SignIn onSignedIn={signedIn} continueTo={next?.appName} />}
            {leaving && <Loading text={`Taking you to ${next.appName}…`} />}
            {state.kind === 'signed-in' && !leaving && (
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
  if (path === '/admin' && isSystemAdmin(user)) return <People me={user} />;
  return (
    <section className={CARD}>
      <p className="text-sm">
        {path === '/admin' ? 'Only system admins can manage people.' : "There's no page here."}
      </p>
      <PageLink to="/" className={`${LINK} mt-3 inline-block text-sm`}>
        Go to the home page
      </PageLink>
    </section>
  );
}
