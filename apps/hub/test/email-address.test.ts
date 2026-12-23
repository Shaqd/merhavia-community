import { describe, expect, it } from 'vitest';
import { maskEmail, normalizeEmail } from '../src/worker/email-address';

describe('maskEmail', () => {
  it('shows the first two letters and the domain', () => {
    expect(maskEmail('eldad@example.com')).toBe('el•••@example.com');
    expect(maskEmail('ab@example.org')).toBe('a•••@example.org');
    expect(maskEmail('a@example.org')).toBe('a•••@example.org');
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
