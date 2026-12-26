// The one place that writes money, moments, days and counts, and that knows the pages' language. The move to Hebrew
// changes LANGUAGE to 'he-IL'. It uses nothing from React or the browser, so Workers can use it too.

const LANGUAGE = 'en-GB';

const shekels = new Intl.NumberFormat(LANGUAGE, {
  style: 'currency',
  currency: 'ILS',
  currencyDisplay: 'narrowSymbol',
  trailingZeroDisplay: 'stripIfInteger',
});

/** ₪70, or ₪12.50 when there are agorot. */
export function money(agorot: number): string {
  return shekels.format(agorot / 100);
}

const moments = new Intl.DateTimeFormat(LANGUAGE, {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Jerusalem',
});

/** A stored moment (2026-12-21T13:40:26Z) as people in Israel say it: 21 Dec 2026, 15:40. */
export function moment(iso: string): string {
  return moments.format(new Date(iso));
}

const days = new Intl.DateTimeFormat(LANGUAGE, { dateStyle: 'full', timeZone: 'UTC' });

/** A date with no time, such as an event's day (2027-01-15), in words: Friday, 15 January 2027. */
export function day(date: string): string {
  return days.format(new Date(`${date}T00:00:00Z`));
}

const counts = new Intl.PluralRules(LANGUAGE);

/** Picks the right form for a count. Hebrew has its own form for two. */
export function counted(count: number, forms: { one: string; two?: string; other: string }): string {
  const rule = counts.select(count);
  return (rule === 'one' || rule === 'two' ? forms[rule] : undefined) ?? forms.other;
}

/**
 * A name inside a sentence, marked so that a Hebrew name in an English sentence, or the other way round,
 * doesn't move the words around it. It does what <bdi> does, but in plain text.
 */
export function isolated(name: string): string {
  return `\u2068${name}\u2069`;
}

/** Sorts names the way a Hebrew reader expects. */
export const byHebrewName = new Intl.Collator('he').compare;
