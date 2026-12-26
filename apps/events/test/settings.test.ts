import { describe, expect, it } from 'vitest';
import { amountOwed, MAX_AMOUNT, storedSettings } from '../src/shared/settings';
import { parseSettings } from '../src/worker/settings';

const FREE = { kind: 'free' };
const SEE = { guests: true, money: false };
const shared = (changes: object) => parseSettings('shared_bbq', { title: 'BBQ', location: '', about: '', price: FREE, membersSee: SEE, ...changes });
const byo = (extras: unknown) => parseSettings('byo_bbq', { title: 'BBQ', location: '', about: '', price: FREE, extras, membersSee: SEE });

describe('event settings', () => {
  it('are tidied, and keep only the fields that belong in them', () => {
    const typed = { title: ' על  האש ', location: '  הגן  של דנה ', about: ' Hi\r\n\n\n\nBring  chairs\n', price: { ...FREE, amount: 5 }, extras: { grills: 2 }, membersSee: { ...SEE, more: true }, other: 1 };
    expect(parseSettings('byo_bbq', typed)).toEqual({
      ok: true,
      data: { title: 'על האש', location: 'הגן של דנה', about: 'Hi\n\nBring  chairs', price: FREE, extras: { grills: 2 }, membersSee: SEE },
    });
    // Grills belong to the other type.
    expect(shared({ extras: { grills: 2 } })).toMatchObject({ ok: true, data: { extras: {} } });
  });

  it('need a title, and a location and an "about" text that may be empty but not very long', () => {
    for (const title of [undefined, '', '  ', 5, 'x'.repeat(61)]) {
      expect([title, shared({ title })]).toEqual([title, { ok: false, error: 'invalid-title' }]);
    }
    for (const location of [undefined, null, 5, 'x'.repeat(101)]) {
      expect([location, shared({ location })]).toEqual([location, { ok: false, error: 'invalid-settings' }]);
    }
    for (const about of [undefined, null, 5, 'x'.repeat(1001)]) {
      expect([about, shared({ about })]).toEqual([about, { ok: false, error: 'invalid-settings' }]);
    }
    for (const input of [undefined, null, 'BBQ', []]) {
      expect([input, parseSettings('shared_bbq', input)]).toEqual([input, { ok: false, error: 'invalid-settings' }]);
    }
  });

  it('take a price that is free, fixed, or per person with children possibly free', () => {
    for (const price of [
      FREE,
      { kind: 'fixed', amount: 20_000 },
      { kind: 'fixed', amount: MAX_AMOUNT },
      { kind: 'per_person', adult: 7_000, child: 3_000 },
      { kind: 'per_person', adult: 7_000, child: 0 },
    ]) {
      expect([price, shared({ price })]).toMatchObject([price, { ok: true, data: { price } }]);
    }
  });

  it('refuse any other price', () => {
    for (const price of [
      undefined,
      'free',
      { kind: 'cheap' },
      { kind: 'fixed' },
      { kind: 'fixed', amount: 0 },
      { kind: 'fixed', amount: -100 },
      { kind: 'fixed', amount: 70.5 },
      { kind: 'fixed', amount: '200' },
      { kind: 'fixed', amount: MAX_AMOUNT + 1 },
      { kind: 'per_person', adult: 7_000 },
      { kind: 'per_person', adult: 0, child: 3_000 },
      { kind: 'per_person', adult: 7_000, child: -1 },
    ]) {
      expect([price, shared({ price })]).toEqual([price, { ok: false, error: 'invalid-price' }]);
    }
  });

  it('say what members see, with a yes or a no for each', () => {
    const all = { guests: false, money: true };
    expect(shared({ membersSee: all })).toMatchObject({ ok: true, data: { membersSee: all } });
    for (const membersSee of [undefined, null, true, {}, { guests: true }, { guests: true, money: 'no' }, { guests: 1, money: false }]) {
      expect([membersSee, shared({ membersSee })]).toEqual([membersSee, { ok: false, error: 'invalid-settings' }]);
    }
  });

  it('saved before there were switches for what members see show who is coming and hide the money', () => {
    expect(storedSettings(JSON.stringify({ title: 'BBQ', location: '', price: FREE, extras: {} }))).toEqual({
      title: 'BBQ',
      location: '',
      about: '',
      price: FREE,
      extras: {},
      membersSee: SEE,
    });
  });

  it("need the type's own extras, as whole numbers", () => {
    expect(byo({ grills: 0 })).toMatchObject({ ok: true });
    for (const extras of [undefined, {}, { grills: '2' }, { grills: 1.5 }, { grills: -1 }, { grills: 101 }]) {
      expect([extras, byo(extras)]).toEqual([extras, { ok: false, error: 'invalid-settings' }]);
    }
  });
});

it('adds up what a registration owes, by the kind of price', () => {
  const family = { adults: 2, children: 3 };
  expect(amountOwed({ kind: 'free' }, family)).toBe(0);
  expect(amountOwed({ kind: 'fixed', amount: 20_000 }, family)).toBe(20_000);
  expect(amountOwed({ kind: 'per_person', adult: 7_000, child: 3_050 }, family)).toBe(2 * 7_000 + 3 * 3_050);
});
