// The one place that writes money, moments, days and counts, and that knows the pages' language. It uses nothing from
// React or the browser, so Workers can use it too.

const LANGUAGE = 'he-IL';

const shekels = new Intl.NumberFormat(LANGUAGE, {
  style: 'currency',
  currency: 'ILS',
  currencyDisplay: 'narrowSymbol',
  trailingZeroDisplay: 'stripIfInteger',
});

/** 70 ₪, or 12.50 ₪ when there are agorot. */
export function money(agorot: number): string {
  return shekels.format(agorot / 100);
}

const moments = new Intl.DateTimeFormat(LANGUAGE, {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Jerusalem',
});

/** A stored moment (2026-12-21T13:40:26Z) as people in Israel say it: 21 בדצמ׳ 2026, 15:40. */
export function moment(iso: string): string {
  return moments.format(new Date(iso));
}

const days = new Intl.DateTimeFormat(LANGUAGE, { dateStyle: 'full', timeZone: 'UTC' });

/** A date with no time, such as an event's day (2027-01-15), in words: יום שישי, 15 בינואר 2027. */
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
 * A name inside a sentence, marked so that an English name in a Hebrew sentence, or the other way round,
 * doesn't move the words around it. It does what <bdi> does, but in plain text.
 */
export function isolated(name: string): string {
  return `\u2068${name}\u2069`;
}

const lists = new Intl.ListFormat(LANGUAGE);

/** Names in a sentence: נועה בר ויוסי כהן. */
export function listed(names: string[]): string {
  // Marked only after they are joined: how "and" is written depends on the letter after it.
  return lists
    .formatToParts(names)
    .map(({ type, value }) => (type === 'element' ? isolated(value) : value))
    .join('');
}

/** Shows a stored number (+972501234567) the way people write it: 050-123-4567. */
export function formatPhone(e164: string): string {
  const local = /^\+972(\d{2})(\d{3})(\d{4})$/.exec(e164);
  return local ? `0${local[1]}-${local[2]}-${local[3]}` : e164;
}

/** Sorts names the way a Hebrew reader expects. */
export const byHebrewName = new Intl.Collator('he').compare;
