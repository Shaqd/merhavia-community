import {
  commonTexts,
  Confirm,
  DoneMessage,
  ErrorText,
  HEADING,
  HINT,
  LINK,
  LoadStatus,
  Page,
  PageLink,
  PANEL,
  PRIMARY,
  SECONDARY,
  useLoaded,
  whatsappLink,
  type Done,
} from '@merhavia/ui';
import { day, isolated } from '@merhavia/ui/format';
import { useState, type ReactNode } from 'react';
import type { EventStatus, SpaceEvent } from '../shared/events';
import { EVENT_TYPES } from '../shared/settings';
import { priceText, texts } from '../shared/texts';
import { api, errorMessage, type Me } from './api';
import { EventBadge } from './EventList';
import { Coming, EventPeople } from './EventPeople';
import { MyRegistration } from './MyRegistration';
import { calendarPath, editEventPath, eventPath, HOME, spacePath } from './paths';
import type { ChangeRegistration } from './RegistrationForm';

/** One event: what people need to know, registering, who is coming, and what its organizers can do with it. */
export function EventPage({ id, me }: { id: number; me: Me }) {
  const loaded = useLoaded(() => api.event(id));
  const [done, setDone] = useState<Done | null>(null);
  const { event, coming, people } = loaded.data ?? {};

  function changeRegistration(isUndo: boolean): ChangeRegistration {
    return async (person, from, to) => {
      const result = to === null ? await api.cancelRegistration(id, person.id) : await api.register(id, person.id, to);
      if (!result.ok) return errorMessage(result);
      loaded.setData(result.data);
      const undo = async () => {
        const failed = await changeRegistration(true)(person, to, from);
        if (failed !== null) setDone({ text: failed });
      };
      const name = person.id === me.id ? null : person.displayName;
      setDone({ text: texts.registration.done(name, from, to), undo: isUndo ? undefined : undo });
      return null;
    };
  }
  const change = changeRegistration(false);

  return (
    <Page
      title={event ? isolated(event.settings.title) : null}
      back={{ to: HOME, label: commonTexts.apps.events }}
      action={event && <EventBadge event={event} />}
    >
      <LoadStatus loaded={loaded} message={errorMessage} />
      {loaded.data && event && (
        <>
          <Details event={event} />
          <MyRegistration details={loaded.data} me={me} change={change} />
          {event.canManage && (
            <Organize
              event={event}
              onChange={(changed, message) => {
                loaded.setData((data) => data && { ...data, event: changed });
                setDone(message);
              }}
            />
          )}
          {coming && event.status !== 'cancelled' && <Coming event={event} coming={coming} />}
          {people && event.status !== 'draft' && <EventPeople event={event} people={people} me={me} change={change} />}
        </>
      )}
      <DoneMessage done={done} onClose={() => setDone(null)} />
    </Page>
  );
}

function Details({ event }: { event: SpaceEvent }) {
  const { type, settings, registerBy } = event;
  const { location, about, price, extras } = settings;
  return (
    <div className={`${PANEL} flex flex-col gap-4 p-4`}>
      <p className={HINT}>{texts.templates.typeLine(type)}</p>
      <dl className="flex flex-col gap-3">
        <Detail label={texts.event.when}>
          {texts.events.when(event.day, event.time)}
          {event.time === null && !event.isPast && <span className={`${HINT} block`}>{texts.event.noTime}</span>}
          {event.status === 'open' && !event.isPast && (
            <a href={calendarPath(event.id)} className={`${LINK} flex min-h-11 w-fit items-center text-sm`}>
              {texts.event.addToCalendar}
            </a>
          )}
        </Detail>
        {location !== '' && (
          <Detail label={texts.event.where}>
            <bdi>{location}</bdi>
          </Detail>
        )}
        <Detail label={texts.event.price}>{priceText(price)}</Detail>
        {registerBy !== null && <Detail label={texts.event.registerBy}>{day(registerBy)}</Detail>}
        {EVENT_TYPES[type].extras.map((extra) => (
          <Detail key={extra} label={texts.extras[extra]}>
            {extras[extra]}
          </Detail>
        ))}
        {about !== '' && (
          <Detail label={texts.event.about}>
            <span dir="auto" className="block break-words whitespace-pre-line">
              {about}
            </span>
          </Detail>
        )}
      </dl>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className={HINT}>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

type OrganizeProps = { event: SpaceEvent; onChange: (event: SpaceEvent, done: Done) => void };

/** For organizers: where the event stands, and the next steps. Publishing is done at once; the others ask first. */
function Organize({ event, onChange }: OrganizeProps) {
  const { status, isPast, space } = event;
  const [asking, setAsking] = useState<EventStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(to: EventStatus) {
    setAsking(null);
    setError(null);
    setBusy(true);
    const result = await api.setEventStatus(event.id, to);
    setBusy(false);
    if (!result.ok) return setError(errorMessage(result));
    const isPublishing = status === 'draft' && to === 'open';
    const undo = isPublishing ? () => change('draft') : undefined;
    onChange(result.data.event, { text: texts.organize.done(status, to), undo });
  }

  const button = (label: string, style: string, onClick: () => void) => (
    <button type="button" disabled={busy} onClick={onClick} className={style}>
      {label}
    </button>
  );
  const isOver = status === 'closed' || status === 'cancelled';
  const needsClosing = status === 'open' && isPast;
  const question = asking && texts.organize.ask(status, asking);

  return (
    <section className={`${PANEL} flex flex-col gap-3 p-4`}>
      <h2 className={HEADING}>{texts.organize.title}</h2>
      <p>{texts.organize.about(status, isPast)}</p>
      <ErrorText text={error} />
      <div className="flex flex-wrap gap-2">
        {status === 'draft' && button(texts.organize.publish, PRIMARY, () => change('open'))}
        {status === 'open' && !isPast && (
          <a
            href={whatsappLink(texts.whatsapp.share(event, location.origin + eventPath(event.id)))}
            target="_blank"
            rel="noreferrer"
            className={PRIMARY}
          >
            {texts.organize.share}
          </a>
        )}
        {needsClosing && button(texts.organize.close, PRIMARY, () => setAsking('closed'))}
        {!isOver && (
          <PageLink to={editEventPath(event.id)} className={SECONDARY}>
            {texts.organize.edit}
          </PageLink>
        )}
        {status === 'open' && !isPast && button(texts.organize.close, SECONDARY, () => setAsking('closed'))}
        {!isOver && button(texts.organize.cancel, SECONDARY, () => setAsking('cancelled'))}
        {isOver && button(texts.organize.reopen, SECONDARY, () => setAsking('open'))}
      </div>
      <p className={HINT}>
        {texts.organize.space}{' '}
        <PageLink to={spacePath(space.id)} className={LINK}>
          <bdi>{space.name}</bdi>
        </PageLink>
      </p>
      {asking && question && <Confirm {...question} onConfirm={() => change(asking)} onKeep={() => setAsking(null)} />}
    </section>
  );
}
