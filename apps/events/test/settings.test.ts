import { describe, expect, it } from 'vitest';
import { MAX_AMOUNT } from '../src/shared/settings';
import { parseSettings } from '../src/worker/settings';

const FREE = { kind: 'free' };
const shared = (changes: object) => parseSettings('shared_bbq', { title: 'BBQ', location: '', about: '', price: FREE, ...changes });
const byo = (extras: unknown) => parseSettings('byo_bbq', { title: 'BBQ', location: '', about: '', price: FREE, extras });

describe('event settings', () => {
  it('are tidied, and keep only the fields that belong in them', () => {
    const typed = { title: ' על  האש ', location: '  הגן  של דנה ', about: ' Hi\r\n\n\n\nBring  chairs\n', price: { ...FREE, amount: 5 }, extras: { grills: 2 }, other: 1 };
    expect(parseSettings('byo_bbq', typed)).toEqual({
      ok: true,
      data: { title: 'על האש', location: 'הגן של דנה', about: 'Hi\n\nBring  chairs', price: FREE, extras: { grills: 2 } },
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

  it("need the type's own extras, as whole numbers", () => {
    expect(byo({ grills: 0 })).toMatchObject({ ok: true });
    for (const extras of [undefined, {}, { grills: '2' }, { grills: 1.5 }, { grills: -1 }, { grills: 101 }]) {
      expect([extras, byo(extras)]).toEqual([extras, { ok: false, error: 'invalid-settings' }]);
    }
  });
});
