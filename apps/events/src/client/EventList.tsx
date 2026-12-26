import { Badge, HINT, LINK, PageLink, PANEL_LINK } from '@merhavia/ui';
import { canRegister, isComing, type SpaceEvent } from '../shared/events';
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
              <Standing event={event} />
            </span>
            <EventBadge event={event} />
          </PageLink>
        </li>
      ))}
    </ul>
  );
}

/** Where the person stands: that they are coming, or that they can register. Nothing about an event that was cancelled. */
function Standing({ event }: { event: SpaceEvent }) {
  if (event.status === 'cancelled') return null;
  if (isComing(event.mine)) {
    return <span className="text-success">{texts.registration.coming(event.mine, event.isPast)}</span>;
  }
  return canRegister(event) && !event.isPast ? <span className={LINK}>{texts.events.toRegister}</span> : null;
}

/** Says where an event stands, unless it is simply open. An organizer still has to close an open event that is past. */
export function EventBadge({ event: { status, isPast, canManage } }: { event: SpaceEvent }) {
  if (status === 'open') return isPast && canManage ? <Badge tone="waiting">{texts.events.toClose}</Badge> : null;
  return <Badge tone={status === 'draft' ? 'waiting' : 'quiet'}>{texts.events.status[status]}</Badge>;
}
