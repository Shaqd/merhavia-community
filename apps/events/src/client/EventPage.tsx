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
  type Done,
} from '@merhavia/ui';
import { day, isolated } from '@merhavia/ui/format';
import { useState, type ReactNode } from 'react';
import type { EventStatus, SpaceEvent } from '../shared/events';
import { EVENT_TYPES } from '../shared/settings';
import { priceText, texts } from '../shared/texts';
import { api, errorMessage } from './api';
import { EventBadge } from './EventList';
import { editEventPath, HOME, spacePath } from './paths';

/** One event: what people need to know, and what its organizers can do with it. */
export function EventPage({ id }: { id: number }) {
  const loaded = useLoaded(() => api.event(id));
  const event = loaded.data?.event;

  return (
    <Page
      title={event ? isolated(event.settings.title) : null}
      back={{ to: HOME, label: commonTexts.apps.events }}
      action={event && <EventBadge event={event} />}
    >
      <LoadStatus loaded={loaded} message={errorMessage} />
      {event && (
        <>
          <Details event={event} />
          {event.canManage && <Organize event={event} onChange={(changed) => loaded.setData({ event: changed })} />}
        </>
      )}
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

/** For organizers: where the event stands, and the next steps. Publishing is done at once; the others ask first. */
function Organize({ event, onChange }: { event: SpaceEvent; onChange: (event: SpaceEvent) => void }) {
  const { status, isPast, space } = event;
  const [asking, setAsking] = useState<EventStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  async function change(to: EventStatus) {
    setAsking(null);
    setError(null);
    setBusy(true);
    const result = await api.setEventStatus(event.id, to);
    setBusy(false);
    if (!result.ok) return setError(errorMessage(result));
    onChange(result.data.event);
    const isPublishing = status === 'draft' && to === 'open';
    setDone({ text: texts.organize.done(status, to), undo: isPublishing ? () => change('draft') : undefined });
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
      <DoneMessage done={done} onClose={() => setDone(null)} />
    </section>
  );
}
