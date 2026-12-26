import { failureText, Field, formErrors, INPUT, type Failure } from '@merhavia/ui';
import { useEffect, useState } from 'react';
import { texts } from '../shared/texts';

// Small pieces shared by the hub's pages. What every app shares is in packages/ui.

export function errorMessage(failure: Failure): string {
  if (failure.error === 'wrong-code') return texts.code.wrong(Number(failure.details.attemptsLeft ?? 0));
  return failureText(failure, texts.errors);
}

type FormField = 'phone' | 'code' | 'email' | 'name' | 'role';

/** Which field of a form each error code is about. */
const FIELDS: Record<string, FormField> = {
  'invalid-phone': 'phone',
  'unknown-phone': 'phone',
  'not-active': 'phone',
  'phone-taken': 'phone',
  'invalid-code': 'code',
  'wrong-code': 'code',
  'no-code': 'code',
  'too-many-attempts': 'code',
  'invalid-email': 'email',
  'invalid-name': 'name',
  'invalid-role': 'role',
};

/** What went wrong in a form that shows these fields. An error about any other one is in `rest`. */
export function fieldErrors(failure: Failure | null, shown: FormField[]) {
  return formErrors(failure, FIELDS, errorMessage, shown);
}

/** The 6-digit code from an email. Phones offer to fill it in from the message. */
export function CodeField({ value, error, onChange }: { value: string; error: string | null; onChange: (code: string) => void }) {
  return (
    <Field label={texts.code.label} error={error}>
      <input
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        maxLength={6}
        pattern="[0-9]{6}"
        dir="ltr"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        className={`${INPUT} tracking-widest`}
      />
    </Field>
  );
}

/** Shows a stored number (+972501234567) the way people write it: 050-123-4567. */
export function formatPhone(e164: string): string {
  const local = /^\+972(\d{2})(\d{3})(\d{4})$/.exec(e164);
  return local ? `0${local[1]}-${local[2]}-${local[3]}` : e164;
}

/**
 * The URL fragment. Opening another /link#<token> in the same tab changes only the fragment, which
 * reloads nothing, so pages that read it must follow it.
 */
export function useHash(): string {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => setHash(location.hash);
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  return hash;
}
