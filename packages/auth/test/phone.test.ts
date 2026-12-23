import { describe, expect, it } from 'vitest';
import { normalizePhone } from '../src/index';

describe('normalizePhone', () => {
  it('turns the usual ways of typing an Israeli mobile number into E.164', () => {
    for (const typed of [
      '050-123-4567',
      '0501234567',
      ' 050 123 4567 ',
      '(050) 123-4567',
      '+972501234567',
      '+972 50 123 4567',
      '+972-050-1234567',
      '00972501234567',
      '972501234567',
      '972-501234567', // how Paybox writes it
    ]) {
      expect([typed, normalizePhone(typed)]).toEqual([typed, '+972501234567']);
    }
  });

  it('rejects anything but 05X and exactly 7 more digits', () => {
    for (const typed of [
      '050-123-456', // a digit missing
      '050-123-45678', // a digit too many
      '+972 50 123 456',
      '972-5012345678',
      '03-123-4567', // a landline
      '077-123-4567',
      '+44 7911 123456', // another country
      '+1 212 555 0100',
      '501234567',
      '+0501234567',
      '05',
      'abc',
      '',
    ]) {
      expect([typed, normalizePhone(typed)]).toEqual([typed, null]);
    }
  });
});
