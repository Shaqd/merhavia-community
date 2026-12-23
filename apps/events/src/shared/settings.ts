// What an event's settings are, for the Worker and the pages alike (docs/DESIGN.md §6). Templates hold
// the same settings, so an event starts as a copy of one.

export type EventType = 'shared_bbq' | 'byo_bbq';

/** A type's extras are the settings that only it has: each is a whole number, listed here with its label. */
type EventTypeDefinition = { name: string; about: string; extras: Record<string, string> };

export const EVENT_TYPES: Record<EventType, EventTypeDefinition> = {
  shared_bbq: { name: 'Shared BBQ', about: 'The organizers buy the food for everyone.', extras: {} },
  byo_bbq: {
    name: 'Bring-your-own BBQ',
    about: 'Each family brings its own food.',
    extras: { grills: 'Grills the organizers supply' },
  },
};

export function isEventType(value: unknown): value is EventType {
  return typeof value === 'string' && Object.hasOwn(EVENT_TYPES, value);
}

/** What one registration owes. Money is always in agorot: ₪70 = 7000. */
export type Price =
  | { kind: 'free' }
  | { kind: 'fixed'; amount: number }
  | { kind: 'per_person'; adult: number; child: number };

export type Settings = { title: string; location: string; price: Price; extras: Record<string, number> };

// Far above any real event, so that a slip like an extra zero or two is noticed.
export const MAX_AMOUNT = 1_000_000; // ₪10,000
export const MAX_EXTRA = 100;
export const MAX_LOCATION_LENGTH = 100;
