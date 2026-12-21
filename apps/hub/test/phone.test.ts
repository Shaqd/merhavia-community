import { describe, expect, it } from 'vitest';
import { maskEmail, normalizePhone } from '../src/worker/phone';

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

  it('keeps other countries as typed with their code', () => {
    expect(normalizePhone('+44 20 7946 0958')).toBe('+442079460958');
  });

  it('rejects what is not a phone number', () => {
    for (const typed of ['', 'abc', '501234567', '+0501234567', '05', '+97250123456789012']) {
      expect([typed, normalizePhone(typed)]).toEqual([typed, null]);
    }
  });
});

describe('maskEmail', () => {
  it('shows the first two letters and the domain', () => {
    expect(maskEmail('eldad@example.com')).toBe('el•••@example.com');
    expect(maskEmail('ab@example.org')).toBe('a•••@example.org');
    expect(maskEmail('a@example.org')).toBe('a•••@example.org');
  });
});
