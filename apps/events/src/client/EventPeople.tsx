import { Badge, byHebrewName, Empty, ErrorText, HEADING, HINT, PANEL, SMALL_BUTTON, whatsappLink } from '@merhavia/ui';
import { useState, type ReactNode } from 'react';
import { isComing, type EventPerson, type Guest, type SpaceEvent } from '../shared/events';
import type { Household } from '../shared/settings';
import { texts } from '../shared/texts';
import type { Me } from './api';
import { Phone } from './GuestList';
import { eventPath } from './paths';
import { RegistrationForm, type ChangeRegistration } from './RegistrationForm';

const byName = (a: { displayName: string }, b: { displayName: string }) => byHebrewName(a.displayName, b.displayName);

function totalOf(households: Household[]): Household {
  const sum = (key: keyof Household) => households.reduce((total, household) => total + household[key], 0);
  return { adults: sum('adults'), children: sum('children') };
}

function Title({ event, households }: { event: SpaceEvent; households: Household[] }) {
  return (
    <div>
      <h2 className={HEADING}>{texts.people.title(event.isPast)}</h2>
      {households.length > 0 && <p className={HINT}>{texts.registration.household(totalOf(households))}</p>}
    </div>
  );
}

/** Who is coming, for the space's members. */
export function Coming({ event, coming }: { event: SpaceEvent; coming: Guest[] }) {
  return (
    <section className="flex flex-col gap-3">
      <Title event={event} households={coming} />
      {coming.length === 0 ? (
        <Empty text={texts.people.nobody} />
      ) : (
        <ul className={PANEL}>
          {[...coming].sort(byName).map((guest, i) => (
            <li key={i} className="flex flex-wrap items-center justify-between gap-x-3 border-b border-faint px-3 py-2 last:border-0">
              <bdi>{guest.displayName}</bdi>
              <span className={HINT}>{texts.registration.household(guest)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type Shown = 'coming' | 'notRegistered' | 'cancelled';

function placeOf({ registration }: EventPerson): Shown {
  if (registration === null) return 'notRegistered';
  return registration.isCancelled ? 'cancelled' : 'coming';
}

type EventPeopleProps = { event: SpaceEvent; people: EventPerson[]; me: Me; change: ChangeRegistration };

/** For organizers: everyone on the space's guest list, by whether they are coming, with what can be done for each. */
export function EventPeople({ event, people, me, change }: EventPeopleProps) {
  const [shown, setShown] = useState<Shown>('coming');
  const lists: Record<Shown, EventPerson[]> = { coming: [], notRegistered: [], cancelled: [] };
  for (const person of [...people].sort(byName)) lists[placeOf(person)].push(person);
  const none = { coming: texts.people.nobody, notRegistered: texts.people.everyoneRegistered, cancelled: texts.people.nobodyCancelled };

  return (
    <section className="flex flex-col gap-3">
      <Title event={event} households={lists.coming.flatMap(({ registration }) => registration ?? [])} />
      <div className="flex flex-wrap gap-2">
        {(['coming', 'notRegistered', 'cancelled'] as const).map((list) => (
          <button
            key={list}
            type="button"
            aria-pressed={shown === list}
            onClick={() => setShown(list)}
            className={`${SMALL_BUTTON} aria-pressed:border-ink aria-pressed:font-medium`}
          >
            {texts.people.lists[list](lists[list].length)}
          </button>
        ))}
      </div>
      {lists[shown].length === 0 ? (
        <Empty text={none[shown]} />
      ) : (
        <ul className={PANEL}>
          {lists[shown].map((person) => (
            <Person key={person.id} event={event} person={person} isMe={person.id === me.id} change={change} />
          ))}
        </ul>
      )}
    </section>
  );
}

type PersonProps = { event: SpaceEvent; person: EventPerson; isMe: boolean; change: ChangeRegistration };

function Person({ event, person, isMe, change }: PersonProps) {
  const { displayName, phone, access, isGuest, registration } = person;
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const coming = isComing(registration) ? registration : null;
  const canChange = event.status === 'open' && (isGuest || coming !== null);

  async function cancel() {
    setError(await change(person, coming, null));
  }

  const button = (label: string, onClick: () => void) => (
    <button type="button" onClick={onClick} aria-label={texts.guests.actionFor(label, displayName)} className={SMALL_BUTTON}>
      {label}
    </button>
  );

  return (
    <li className="flex flex-col gap-2 border-b border-faint px-3 py-2 last:border-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex flex-col items-start">
          <span className="flex flex-wrap items-center gap-2">
            <bdi>{displayName}</bdi>
            {access === 'invited' && <Badge tone="waiting">{texts.guests.invited}</Badge>}
            {access === 'none' && <Badge tone="quiet">{texts.guests.noAccess}</Badge>}
            {!isGuest && <Badge tone="quiet">{texts.people.leftSpace}</Badge>}
          </span>
          {registration && <span className={HINT}>{texts.people.registered(registration, event.status !== 'cancelled')}</span>}
          {phone !== null && <Phone number={phone} />}
        </div>
        {!editing && (
          <span className="ms-auto flex flex-wrap justify-end gap-2">
            {!isMe && <WhatsApp event={event} person={person} />}
            {canChange && button(coming ? texts.people.change : texts.people.register, () => setEditing(true))}
            {canChange && coming && button(texts.people.cancel, cancel)}
          </span>
        )}
      </div>
      <ErrorText text={error} />
      {editing && canChange && (
        <RegistrationForm
          price={registration?.price ?? event.settings.price}
          household={registration}
          submitLabel={coming ? texts.form.save : texts.people.register}
          save={(household) => change(person, coming, household)}
          onClose={() => setEditing(false)}
        />
      )}
    </li>
  );
}

/**
 * Opens WhatsApp to someone who hasn't registered, or whom an organizer registered, with a message to send. It has the
 * event's address only when they can use it: someone who never joined can't open it.
 */
function WhatsApp({ event, person }: { event: SpaceEvent; person: EventPerson }): ReactNode {
  const { displayName, phone, access, registration } = person;
  if (event.status !== 'open' || event.isPast || phone === null) return null;
  const url = access === 'active' && event.isRegistrationOpen ? location.origin + eventPath(event.id) : null;
  let label: string;
  let message: string;
  if (registration === null) {
    label = texts.people.remind;
    message = texts.whatsapp.remind(displayName, event, url);
  } else if (!registration.isCancelled && registration.addedBy !== null) {
    label = texts.people.tell;
    message = texts.whatsapp.registered(displayName, event, registration, url);
  } else return null;
  return (
    <a
      href={whatsappLink(message, phone)}
      target="_blank"
      rel="noreferrer"
      aria-label={texts.guests.actionFor(label, displayName)}
      className={SMALL_BUTTON}
    >
      {label}
    </a>
  );
}
