import { Badge, HINT, PageLink, PANEL_LINK } from '@merhavia/ui';
import type { SpaceEvent } from '../shared/events';
import { texts } from '../shared/texts';
import { eventPath } from './paths';

/** Events as links to their pages. `showSpace` is for lists that mix the events of several spaces. */
export function EventList({ events, showSpace = false }: { events: SpaceEvent[]; showSpace?: boolean }) {
  return (
    <ul className="flex flex-col gap-2">
      {events.map((event) => (
        <li key={event.id}>
          <PageLink to={eventPath(event.id)} className={PANEL_LINK}>
            {/* items-start, so that an English title starts where the Hebrew line under it does. */}
            <span className="flex min-w-0 flex-col items-start">
              <bdi className="font-medium">{event.settings.title}</bdi>
              <span>{texts.events.when(event.day, event.time)}</span>
              {showSpace && <bdi className={HINT}>{event.space.name}</bdi>}
            </span>
            <EventBadge event={event} />
          </PageLink>
        </li>
      ))}
    </ul>
  );
}

/** Says where an event stands, unless it is simply open. An open event that is past still has to be closed. */
export function EventBadge({ event: { status, isPast } }: { event: SpaceEvent }) {
  if (status === 'open') return isPast ? <Badge tone="waiting">{texts.events.toClose}</Badge> : null;
  return <Badge tone={status === 'draft' ? 'waiting' : 'quiet'}>{texts.events.status[status]}</Badge>;
}
