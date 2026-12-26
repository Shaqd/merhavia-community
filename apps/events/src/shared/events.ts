// What an event is, for the Worker and the pages alike (docs/DESIGN.md §6).

import type { EventType, Household, Price, Settings } from './settings';

/** Only its organizers see a draft. Closed and cancelled events are over, and can be reopened. */
export type EventStatus = 'draft' | 'open' | 'closed' | 'cancelled';

/** What each status can change to. An open event goes back to a draft only to undo "Publish", before anyone registers. */
export const STATUS_CHANGES: Record<EventStatus, readonly EventStatus[]> = {
  draft: ['open', 'cancelled'],
  open: ['draft', 'closed', 'cancelled'],
  closed: ['open'],
  cancelled: ['open'],
};

/** Days are dates in Israel (2027-01-15) and the time is in Israel too (18:30). */
export type EventDates = { day: string; time: string | null; registerBy: string | null };

/** One person's registration. It is cancelled, never deleted. */
export type Registration = Household & {
  /** The event's price when they first registered. Changing their numbers, or the event's price, doesn't change it. */
  price: Price;
  /** In agorot. */
  owed: number;
  isCancelled: boolean;
  /** The organizer who registered them, or null if they did it themself. */
  addedBy: string | null;
};

/** An event as one person sees it. */
export type SpaceEvent = EventDates & {
  id: number;
  space: { id: number; name: string };
  type: EventType;
  status: EventStatus;
  settings: Settings;
  /** Closed, cancelled, or from the day after its day. Worked out for each answer, never saved. */
  isPast: boolean;
  /** Published, and its last day to register hasn't passed. Its organizers can still register people after that day. */
  isRegistrationOpen: boolean;
  canManage: boolean;
  /** On the space's guest list. A community admin may not be, and someone who registered may have left it since. */
  isGuest: boolean;
  /** This person's own registration. */
  mine: Registration | null;
};

/** Whether this person can register, change their numbers or cancel now. */
export function canRegister({ status, isRegistrationOpen, canManage, isGuest, mine }: SpaceEvent): boolean {
  return status === 'open' && (isRegistrationOpen || canManage) && (isGuest || isComing(mine));
}

export function isComing(registration: Registration | null): registration is Registration {
  return registration !== null && !registration.isCancelled;
}

/** Someone who is coming, as the space's members see them. */
export type Guest = Household & { displayName: string };

/** Someone on the space's guest list, or who registered and has left it since, as the organizers see them. */
export type EventPerson = {
  id: number;
  displayName: string;
  /** Null once they have left the space. */
  phone: string | null;
  access: Access;
  /** On the space's guest list. */
  isGuest: boolean;
  registration: Registration | null;
};

/** Whether someone can open the Events app: 'invited' people haven't joined yet, and 'none' have lost their access. */
export type Access = 'active' | 'invited' | 'none';

/** What an event's page shows. */
export type EventDetails = {
  event: SpaceEvent;
  /** The names of the space's admins: who to ask. */
  organizers: string[];
  /** For members, unless an organizer hides it. */
  coming?: Guest[];
  /** For organizers. */
  people?: EventPerson[];
};

/** What a new event starts from: one of the space's templates, a common one, or an earlier event. */
export type EventSource = { template: number } | { event: number };
