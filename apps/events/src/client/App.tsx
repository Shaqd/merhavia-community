import { APPS } from '@merhavia/auth';
import { AppHeader, LoadStatus, Page, PageLink, PANEL, PRIMARY, SECONDARY, useLoaded, usePath } from '@merhavia/ui';
import { texts } from '../shared/texts';
import { api, errorMessage, type Me } from './api';
import { EditEvent, NewEvent } from './EventForm';
import { EventPage } from './EventPage';
import { EventsPage, PastEvents } from './EventsPage';
import { HOME } from './paths';
import { SpacePage } from './SpacePage';
import { CommonTemplates, SpaceTemplates } from './Templates';

// Everyone signs in on the hub, whose cookie this app sees too (docs/DESIGN.md §5). This
// page asks the Worker who is signed in, and sends people without a session to the hub's sign-in,
// which brings them back here afterwards.

const HUB = APPS.hub.path;

export function App() {
  const loaded = useLoaded(api.me);
  const { data: me, failure } = loaded;
  // Someone signed in without access to Events still gets their name in the header, so they can sign out.
  const person =
    me ??
    (failure?.error === 'no-access' ? { displayName: String(failure.details.displayName ?? ''), isSystemAdmin: false } : null);

  return (
    <>
      <AppHeader app="events" person={person} />
      <main className="p-4">
        {me ? (
          <CurrentPage me={me} />
        ) : failure?.error === 'signed-out' ? (
          <SignIn />
        ) : failure?.error === 'no-access' ? (
          <NoAccess displayName={String(failure.details.displayName ?? '')} />
        ) : (
          <Page title={null}>
            <LoadStatus loaded={loaded} message={errorMessage} />
          </Page>
        )}
      </main>
    </>
  );
}

function SignIn() {
  return (
    <Page title={texts.signIn.title}>
      <div className={`${PANEL} flex flex-col gap-3 p-4`}>
        <p>{texts.signIn.explanation}</p>
        {/* A button, not an automatic redirect: if the cookie ever failed to reach this app,
            sending people to the hub and back would otherwise loop forever. */}
        <a href={`${HUB}?next=${encodeURIComponent(location.pathname + location.search + location.hash)}`} className={PRIMARY}>
          {texts.signIn.button}
        </a>
      </div>
    </Page>
  );
}

function NoAccess({ displayName }: { displayName: string }) {
  return (
    <Page title={texts.noAccess.title(displayName)}>
      <div className={`${PANEL} flex flex-col gap-3 p-4`}>
        <p>{texts.noAccess.explanation}</p>
        <a href={HUB} className={SECONDARY}>
          {texts.noAccess.toHub}
        </a>
      </div>
    </Page>
  );
}

// Pages, all under /events:
//   (nothing)                  what is coming up, and an organizer's spaces
//   /past                      past events
//   /<id>, /<id>/edit          an event
//   /spaces/<id>               a space, with /new for a new event in it and /templates
//   /templates                 the common templates
function CurrentPage({ me }: { me: Me }) {
  const path = usePath().slice(HOME.length).replace(/\/$/, '');
  if (path === '') return <EventsPage me={me} />;
  if (path === '/past') return <PastEvents />;
  if (path === '/templates') return <CommonTemplates />;

  // Keyed by the id, so going from one event or space to another starts afresh.
  const [, eventId, edit] = /^\/(\d+)(\/edit)?$/.exec(path) ?? [];
  if (eventId) return edit ? <EditEvent key={eventId} id={Number(eventId)} /> : <EventPage key={eventId} id={Number(eventId)} me={me} />;
  const [, spaceId, part] = /^\/spaces\/(\d+)(\/new|\/templates)?$/.exec(path) ?? [];
  if (spaceId && part === '/new') return <NewEvent key={spaceId} spaceId={Number(spaceId)} />;
  if (spaceId && part === '/templates') return <SpaceTemplates key={spaceId} spaceId={Number(spaceId)} />;
  if (spaceId) return <SpacePage key={spaceId} id={Number(spaceId)} me={me} />;

  return (
    <Page title={texts.notFound.title}>
      <PageLink to={HOME} className={`${SECONDARY} self-start`}>
        {texts.notFound.toEvents}
      </PageLink>
    </Page>
  );
}
