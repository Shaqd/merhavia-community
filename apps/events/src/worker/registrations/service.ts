import { isComing, type EventDetails, type EventPerson, type SpaceEvent } from '../../shared/events';
import { amountOwed, MAX_PEOPLE, type Household } from '../../shared/settings';
import { getEvent } from '../events/service';
import type { Asking, Result } from '../http';
import { isWholeNumber } from '../settings';
import * as repo from './repository';

// Who can do what about registering (docs/DESIGN.md §6):
// - A member registers themself, changes their numbers and cancels, until the last day to register.
// - Whoever manages the space does that for anyone on its guest list, also after that day, until the event is closed.
// - Someone who left the space can still change or cancel the registration they have, but not register again.
// To anyone who may not see the event, it answers as if it didn't exist.

/** What an event's page shows. Members don't get what an organizer hides, nor anyone's phone number or money. */
export async function getDetails(db: D1Database, asking: Asking, eventId: number): Promise<Result<EventDetails>> {
  const event = await getEvent(db, asking, eventId);
  if (!event.ok) return event;
  const { canManage, settings, space } = event.data;
  const [organizers, people, coming] = await Promise.all([
    repo.listOrganizers(db, space.id),
    canManage ? repo.listPeople(db, event.data) : undefined,
    !canManage && settings.membersSee.guests ? repo.listComing(db, eventId) : undefined,
  ]);
  return { ok: true, data: { event: event.data, organizers, people, coming } };
}

/** Registers a person, or changes how many are coming with them. */
export async function register(
  db: D1Database,
  asking: Asking,
  eventId: number,
  userId: number,
  body: Record<string, unknown>,
): Promise<Result<EventDetails>> {
  const found = await findPerson(db, asking, eventId, userId);
  if (!found.ok) return found;
  const household = parseHousehold(body);
  if (household === null) return { ok: false, error: 'invalid-people' };
  const { event, person } = found.data;
  const price = person.registration?.price ?? event.settings.price;
  const owed = amountOwed(price, household);
  await repo.saveRegistration(db, { ...household, eventId, userId, price, owed, savedBy: asking.viewer.id });
  return getDetails(db, asking, eventId);
}

export async function cancel(db: D1Database, asking: Asking, eventId: number, userId: number): Promise<Result<EventDetails>> {
  const found = await findPerson(db, asking, eventId, userId);
  if (!found.ok) return found;
  await repo.cancelRegistration(db, eventId, userId, asking.viewer.id);
  return getDetails(db, asking, eventId);
}

/** The event and the person, if this viewer may change that person's registration now. */
async function findPerson(
  db: D1Database,
  asking: Asking,
  eventId: number,
  userId: number,
): Promise<Result<{ event: SpaceEvent; person: EventPerson }>> {
  const found = await getEvent(db, asking, eventId);
  if (!found.ok) return found;
  const event = found.data;
  if (userId !== asking.viewer.id && !event.canManage) return { ok: false, error: 'forbidden' };
  if (event.canManage && (event.status === 'closed' || event.status === 'cancelled')) return { ok: false, error: 'event-over' };
  if (event.status !== 'open' || !(event.isRegistrationOpen || event.canManage)) return { ok: false, error: 'registration-closed' };

  const person = await repo.getPerson(db, event, userId);
  if (person === null || !(person.isGuest || isComing(person.registration))) return { ok: false, error: 'not-a-guest' };
  return { ok: true, data: { event, person } };
}

/** Whoever registers is an adult, so there is always at least one. */
function parseHousehold({ adults, children }: Record<string, unknown>): Household | null {
  return isWholeNumber(adults, 1, MAX_PEOPLE) && isWholeNumber(children, 0, MAX_PEOPLE) ? { adults, children } : null;
}
