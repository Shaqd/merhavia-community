import { describe, expect, it } from 'vitest';
import { failureText, formErrors, type Failure } from '../src/api';
import { commonTexts } from '../src/texts';

const failure = (error: string): Failure => ({ ok: false, error, details: {} });

it("prefers the app's own text, then the shared one, then a general one", () => {
  const text = (error: string) => failureText(failure(error), { 'invalid-name': 'Enter a name.' });
  expect(text('invalid-name')).toBe('Enter a name.');
  expect(text('network')).toBe(commonTexts.errors.network);
  expect(text('something-new')).toBe(commonTexts.unknownError);
});

describe('where a form shows what went wrong', () => {
  const FIELDS = { 'invalid-name': 'name', 'invalid-phone': 'phone', 'phone-taken': 'phone' } as const;
  const errors = (error: string | null) => formErrors(error === null ? null : failure(error), FIELDS, (f) => `text: ${f.error}`);

  it('is under the field the error is about, and nowhere else', () => {
    const { on, rest } = errors('phone-taken');
    expect([on('phone'), on('name'), rest]).toEqual(['text: phone-taken', null, null]);
  });

  it('is above the buttons when it is about no field', () => {
    const { on, rest } = errors('network');
    expect([on('phone'), on('name'), rest]).toEqual([null, null, 'text: network']);
  });

  it("is above the buttons when its field isn't on screen, so it is never lost", () => {
    const { on, rest } = formErrors(failure('invalid-phone'), FIELDS, () => 'text', ['name']);
    expect([on('phone'), on('name'), rest]).toEqual([null, null, 'text']);
  });

  it('is nowhere when nothing went wrong', () => {
    const { on, rest } = errors(null);
    expect([on('phone'), rest]).toEqual([null, null]);
  });
});
