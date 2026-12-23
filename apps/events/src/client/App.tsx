import { APPS } from '@merhavia/auth';
import { AppHeader, CARD, ErrorText, PageLink, PRIMARY, usePath } from '@merhavia/ui';
import { useEffect, useState } from 'react';
import { api, errorMessage, type Me } from './api';
import { HOME } from './paths';
import { SpacePage } from './SpacePage';
import { Spaces } from './Spaces';
import { CommonTemplates, SpaceTemplates } from './Templates';

// Everyone signs in on the hub, whose cookie this app sees too (docs/DESIGN.md §5). This
// page asks the Worker who is signed in, and sends people without a session to the hub's sign-in,
// which brings them back here afterwards.

type State =
  | { kind: 'loading' }
  | { kind: 'error'; text: string }
  | { kind: 'signed-out' }
  | { kind: 'no-access'; displayName: string }
  | { kind: 'signed-in'; me: Me };

const HUB = APPS.hub.path;

export function App() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    api.me().then((result) => {
      if (result.ok) setState({ kind: 'signed-in', me: result.data });
      else if (result.error === 'signed-out') setState({ kind: 'signed-out' });
      else if (result.error === 'no-access') setState({ kind: 'no-access', displayName: String(result.details.displayName ?? '') });
      else setState({ kind: 'error', text: errorMessage(result) });
    });
  }, []);

  return (
    <>
      <AppHeader title="Events" />
      <main className="p-4">
        {state.kind === 'loading' && <p className="text-sm text-stone-500">Loading…</p>}
        {state.kind === 'error' && <ErrorText text={state.text} />}
        {state.kind === 'signed-out' && (
          <section className={`${CARD} flex flex-col gap-3`}>
            <h2 className="text-xl font-semibold">Sign in</h2>
            <p className="text-sm text-stone-700">
              You sign in once on the community hub, with your phone number, and it brings you back here.
            </p>
            {/* A button, not an automatic redirect: if the cookie ever failed to reach this app,
                sending people to the hub and back would otherwise loop forever. */}
            <a
              href={`${HUB}?next=${encodeURIComponent(location.pathname + location.search + location.hash)}`}
              className={`${PRIMARY} text-center`}
            >
              Sign in
            </a>
          </section>
        )}
        {state.kind === 'no-access' && (
          <section className={`${CARD} flex flex-col gap-3`}>
            <h2 className="text-xl font-semibold">
              Hi, <bdi>{state.displayName}</bdi>
            </h2>
            <p className="text-sm text-stone-700">You don't have access to Events yet. Ask an admin to add you.</p>
            <a href={HUB} className="text-sm underline">
              Go to the community hub
            </a>
          </section>
        )}
        {state.kind === 'signed-in' && <Page me={state.me} />}
      </main>
    </>
  );
}

// Pages: /events (the spaces), /events/spaces/<id>, /events/spaces/<id>/templates and
// /events/templates (the common ones).
function Page({ me }: { me: Me }) {
  const path = usePath().slice(HOME.length).replace(/\/$/, '');
  const [, spaceId, spaceTemplates] = /^\/spaces\/(\d+)(\/templates)?$/.exec(path) ?? [];

  if (path === '') return <Spaces me={me} />;
  if (path === '/templates') return <CommonTemplates />;
  if (spaceId && spaceTemplates) return <SpaceTemplates key={spaceId} spaceId={Number(spaceId)} />;
  // Keyed by the id, so going from one space to another starts afresh.
  if (spaceId) return <SpacePage key={spaceId} id={Number(spaceId)} me={me} />;
  return (
    <section className={CARD}>
      <p className="text-sm text-stone-700">There's no page here.</p>
      <PageLink to={HOME} className="mt-3 inline-block text-sm underline">
        Go to Events
      </PageLink>
    </section>
  );
}
