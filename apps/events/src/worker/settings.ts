import { isRecord, normalizeName } from '@merhavia/auth';
import { EVENT_TYPES, MAX_AMOUNT, MAX_EXTRA, MAX_LOCATION_LENGTH, type EventType, type Price, type Settings } from '../shared/settings';
import type { Result } from './http';

/** Checks settings someone sent against the event type, and keeps only the fields that belong in them. */
export function parseSettings(type: EventType, input: unknown): Result<Settings> {
  if (!isRecord(input)) return { ok: false, error: 'invalid-settings' };

  const title = normalizeName(input.title);
  if (title === null) return { ok: false, error: 'invalid-title' };

  // May be empty: a template doesn't always know where its events will be.
  const location = typeof input.location === 'string' ? input.location.trim().replace(/\s+/g, ' ') : null;
  if (location === null || location.length > MAX_LOCATION_LENGTH) return { ok: false, error: 'invalid-settings' };

  const price = parsePrice(input.price);
  if (price === null) return { ok: false, error: 'invalid-price' };

  const extras: Record<string, number> = {};
  for (const key of Object.keys(EVENT_TYPES[type].extras)) {
    const value = isRecord(input.extras) ? input.extras[key] : undefined;
    if (!isWholeNumber(value, 0, MAX_EXTRA)) return { ok: false, error: 'invalid-settings' };
    extras[key] = value;
  }
  return { ok: true, data: { title, location, price, extras } };
}

// An amount of zero is refused, since that is what "free" is for. Only children can be free of charge.
function parsePrice(input: unknown): Price | null {
  if (!isRecord(input)) return null;
  const { kind, amount, adult, child } = input;
  if (kind === 'free') return { kind };
  if (kind === 'fixed' && isWholeNumber(amount, 1, MAX_AMOUNT)) return { kind, amount };
  if (kind === 'per_person' && isWholeNumber(adult, 1, MAX_AMOUNT) && isWholeNumber(child, 0, MAX_AMOUNT)) {
    return { kind, adult, child };
  }
  return null;
}

function isWholeNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}
