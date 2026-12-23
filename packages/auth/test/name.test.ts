import { describe, expect, it } from 'vitest';
import { normalizeName } from '../src/index';

describe('normalizeName', () => {
  it('trims and collapses spaces', () => {
    expect(normalizeName('  דנה   לוי ')).toBe('דנה לוי');
  });

  it('rejects empty and overlong names, and anything that is not text', () => {
    expect(normalizeName('   ')).toBeNull();
    expect(normalizeName('א'.repeat(60))).toBe('א'.repeat(60));
    expect(normalizeName('א'.repeat(61))).toBeNull();
    for (const input of [undefined, null, 7, ['x']]) expect([input, normalizeName(input)]).toEqual([input, null]);
  });
});
