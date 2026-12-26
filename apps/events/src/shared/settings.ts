// What an event's settings are, for the Worker and the pages alike (docs/DESIGN.md §6). Templates hold
// the same settings, so an event starts as a copy of one.

export type EventType = 'shared_bbq' | 'byo_bbq';

/** The settings that only some types have. Each is a whole number. */
export type Extra = 'grills';

/** A type's extras are the settings that only it has. Their names and labels are in texts.ts. */
export const EVENT_TYPES: Record<EventType, { extras: readonly Extra[] }> = {
  shared_bbq: { extras: [] },
  byo_bbq: { extras: ['grills'] },
};

export function isEventType(value: unknown): value is EventType {
  return typeof value === 'string' && Object.hasOwn(EVENT_TYPES, value);
}

/** What one registration owes. Money is always in agorot: ₪70 = 7000. */
export type Price =
  | { kind: 'free' }
  | { kind: 'fixed'; amount: number }
  | { kind: 'per_person'; adult: number; child: number };

export type Settings = { title: string; location: string; about: string; price: Price; extras: Record<string, number> };

/**
 * Settings as they were stored, with what was added to them since. Settings only ever gain fields, so this is the
 * one place that knows what an older template lacks.
 */
export function storedSettings(json: string): Settings {
  return { about: '', ...(JSON.parse(json) as Omit<Settings, 'about'>) };
}

// Far above any real event, so that a slip like an extra zero or two is noticed.
export const MAX_AMOUNT = 1_000_000; // ₪10,000
export const MAX_EXTRA = 100;
export const MAX_LOCATION_LENGTH = 100;
export const MAX_ABOUT_LENGTH = 1000;
