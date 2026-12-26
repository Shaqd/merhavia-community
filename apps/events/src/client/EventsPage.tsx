import { commonTexts, Empty, LINK, LoadStatus, Page, PageLink, useLoaded, type Result } from '@merhavia/ui';
import type { SpaceEvent } from '../shared/events';
import { texts } from '../shared/texts';
import { api, errorMessage, type Me, type Space } from './api';
import { EventList } from './EventList';
import { HOME, PAST } from './paths';
import { YourSpaces } from './Spaces';

async function loadHome(): Promise<Result<{ events: SpaceEvent[]; spaces: Space[] }>> {
  const [events, spaces] = await Promise.all([api.events(), api.spaces()]);
  if (!events.ok) return events;
  return spaces.ok ? { ok: true, data: { ...events.data, ...spaces.data } } : spaces;
}

/** The app's main page: what is coming up in all of a person's spaces and, for organizers, those spaces. */
export function EventsPage({ me }: { me: Me }) {
  const loaded = useLoaded(loadHome);
  if (loaded.data === null) {
    return (
      <Page title={texts.events.title}>
        <LoadStatus loaded={loaded} message={errorMessage} />
      </Page>
    );
  }

  const { events, spaces } = loaded.data;
  const inNoSpace = spaces.length === 0 && !me.isCommunityAdmin;
  return (
    <Page title={texts.events.title}>
      {events.length === 0 ? (
        <Empty text={inNoSpace ? texts.spaces.none : texts.events.none} />
      ) : (
        <EventList events={events} showSpace />
      )}
      <PageLink to={PAST} className={`${LINK} inline-flex min-h-11 items-center self-start`}>
        {texts.events.pastTitle}
      </PageLink>
      <YourSpaces spaces={spaces.filter((space) => space.canManage)} me={me} />
    </Page>
  );
}

export function PastEvents() {
  const loaded = useLoaded(api.pastEvents);
  const events = loaded.data?.events;
  return (
    <Page title={texts.events.pastTitle} back={{ to: HOME, label: commonTexts.apps.events }}>
      <LoadStatus loaded={loaded} message={errorMessage} />
      {events && (events.length === 0 ? <Empty text={texts.events.noPast} /> : <EventList events={events} showSpace />)}
    </Page>
  );
}
