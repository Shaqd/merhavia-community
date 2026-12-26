import { isSystemAdmin } from '@merhavia/auth';
import {
  AppHeader,
  commonTexts,
  LINK,
  Loading,
  LoadStatus,
  navigate,
  Page,
  PageLink,
  PANEL,
  useLoaded,
  usePath,
} from '@merhavia/ui';
import { useEffect, useState } from 'react';
import { texts } from '../shared/texts';
import { api, type User } from './api';
import { Home } from './Home';
import { LinkPage } from './LinkPage';
import { nextPage } from './next';
import { People } from './People';
import { SignIn } from './SignIn';
import { errorMessage, useHash } from './ui';

// Pages: / (my account, or sign-in), /admin (people, system admins only), /link#<token> (one-time links).
// Another app sends people to /?next=<its path> to sign in; they go back there once signed in. A one-time
// link can lead on to a page the same way: /link?next=<path>#<token>.
export function App() {
  const path = usePath();
  const hash = useHash();
  const session = useLoaded(api.session);
  const [next] = useState(() => (['/', '/link'].includes(location.pathname) ? nextPage(location.search, location.origin) : null));
  const user = session.data?.user ?? null;
  const signedOut = user === null && session.failure?.error === 'signed-out';
  // A link is used before leaving, even if someone is already signed in on this device.
  const leaving = next !== null && user !== null && path !== '/link';

  useEffect(() => {
    // replace, not assign: Back from the app shouldn't land on this redirect again.
    if (leaving) location.replace(next.path);
  }, [leaving, next]);

  const signedIn = (user: User) => session.setData({ user });

  function page() {
    if (path === '/link') {
      return (
        // Keyed by the token, so opening another link in this tab starts afresh.
        <LinkPage
          key={hash}
          token={hash.slice(1)}
          next={next}
          onSignedIn={(user) => {
            signedIn(user);
            // Replace the history entry, so the spent token doesn't linger in Back or the address bar.
            navigate('/', { replace: true });
          }}
        />
      );
    }
    if (signedOut) return <SignIn onSignedIn={signedIn} continueTo={next ? commonTexts.apps[next.app] : undefined} />;
    if (user === null) {
      return (
        <Page title={null}>
          <LoadStatus loaded={session} message={errorMessage} />
        </Page>
      );
    }
    if (leaving) {
      return (
        <Page title={null}>
          <Loading text={texts.signIn.takingYou(commonTexts.apps[next.app])} />
        </Page>
      );
    }
    return <SignedInPage path={path} user={user} />;
  }

  return (
    <>
      <AppHeader app="hub" person={user && { displayName: user.displayName, isSystemAdmin: isSystemAdmin(user) }} />
      <main className="p-4">{page()}</main>
    </>
  );
}

function SignedInPage({ path, user }: { path: string; user: User }) {
  if (path === '/') return <Home user={user} />;
  const isPeople = path === '/admin';
  if (isPeople && isSystemAdmin(user)) return <People me={user} />;
  return (
    <Page title={isPeople ? texts.people.title : texts.notFound.title}>
      <div className={`${PANEL} flex flex-col items-start gap-1 p-4`}>
        <p>{isPeople ? texts.people.adminsOnly : texts.notFound.message}</p>
        <PageLink to="/" className={`${LINK} inline-flex min-h-11 items-center`}>
          {texts.notFound.goHome}
        </PageLink>
      </div>
    </Page>
  );
}
