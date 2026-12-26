import { expect, it } from 'vitest';
import { byHebrewName, counted, day, isolated, moment, money } from '../src/format';

/** Without the marks that keep an amount in order inside a Hebrew sentence. */
const plain = (text: string) => text.replace(/\u200f/g, '').replace(/\u00a0/g, ' ');

it('writes money from agorot, with agorot only when there are some', () => {
  expect([7000, 1250, 1205, 0, 1_000_000].map(money).map(plain)).toEqual(['70 ₪', '12.50 ₪', '12.05 ₪', '0 ₪', '10,000 ₪']);
});

it('writes moments in Israel time, in summer and winter, wherever the browser is', () => {
  expect(moment('2026-12-26T22:30:00Z')).toBe('27 בדצמ׳ 2026, 0:30');
  expect(moment('2026-07-01T10:00:00Z')).toBe('1 ביולי 2026, 13:00');
});

it('writes a date in words, the same day wherever the browser is', () => {
  expect(day('2027-01-15')).toBe('יום שישי, 15 בינואר 2027');
});

it('picks the form for a count', () => {
  const people = (n: number) => counted(n, { one: 'אחד', two: 'שניים', other: String(n) });
  expect([0, 1, 2, 3, 20, 21].map(people)).toEqual(['0', 'אחד', 'שניים', '3', '20', '21']);
  expect(counted(2, { one: 'אחד', other: 'כמה' })).toBe('כמה');
});

it('marks a name inside a sentence without changing it', () => {
  expect(isolated('דנה')).toBe('\u2068דנה\u2069');
});

it('sorts names in Hebrew order', () => {
  expect(['נועה', 'אבי', 'דנה'].sort(byHebrewName)).toEqual(['אבי', 'דנה', 'נועה']);
});
