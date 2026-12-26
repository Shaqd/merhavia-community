// No imports: apps/hub/scripts/create-admin.ts runs this file directly under Node.

/**
 * ISO 8601 UTC with whole seconds, e.g. 2026-12-21T13:40:26Z: the same shape as the tables'
 * strftime defaults, so stored timestamps compare correctly as text.
 */
export function isoSeconds(date: Date): string {
  return `${date.toISOString().slice(0, 19)}Z`;
}

const israelClock = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' });

/** The moment of a day and time in Israel, such as 2027-01-15 and 18:30. */
export function israelMoment(day: string, time: string): Date {
  // Israel is 3 hours ahead of UTC in summer and 2 in winter: whichever makes its clocks show this time.
  const ahead = (hours: number) => new Date(Date.parse(`${day}T${time}:00Z`) - hours * 3_600_000);
  return israelClock.format(ahead(3)) === `${day} ${time}` ? ahead(3) : ahead(2);
}

const israelDays = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jerusalem' });

/** The date in Israel at this moment, such as 2027-01-15. The only place that answers "what day is it". */
export function israelDay(now: Date): string {
  return israelDays.format(now); // Swedish dates are written this way
}
