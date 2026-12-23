import { describe, expect, it } from 'vitest';
import { maskEmail, normalizeEmail, normalizeName, normalizePhone } from '../src/worker/fields';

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

describe('maskEmail', () => {
  it('shows the first two letters and the domain', () => {
    expect(maskEmail('eldad@example.com')).toBe('el•••@example.com');
    expect(maskEmail('ab@example.org')).toBe('a•••@example.org');
    expect(maskEmail('a@example.org')).toBe('a•••@example.org');
  });
});

describe('normalizeName', () => {
  it('trims and collapses spaces', () => {
    expect(normalizeName('  דנה   לוי ')).toBe('דנה לוי');
  });

  it('rejects empty and overlong names', () => {
    expect(normalizeName('   ')).toBeNull();
    expect(normalizeName('א'.repeat(60))).toBe('א'.repeat(60));
    expect(normalizeName('א'.repeat(61))).toBeNull();
  });
});

describe('normalizeEmail', () => {
  it('trims and lower-cases', () => {
    expect(normalizeEmail('  Dana.Levi@Example.COM ')).toBe('dana.levi@example.com');
  });

  it('rejects what is not an email address', () => {
    for (const typed of ['', 'dana', 'dana@', '@example.com', 'dana@example', 'da na@example.com', 'a@b@example.com']) {
      expect([typed, normalizeEmail(typed)]).toEqual([typed, null]);
    }
  });
});
