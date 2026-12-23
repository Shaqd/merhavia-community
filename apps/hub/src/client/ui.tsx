import { MAX_NAME_LENGTH } from '@merhavia/auth';
import { failureText, INPUT, type Failure } from '@merhavia/ui';
import { useEffect, useState } from 'react';

// Small pieces shared by the hub's pages. What every app shares is in packages/ui.

// What to tell people for each error code the API answers with.
const MESSAGES: Record<string, string> = {
  'invalid-phone': 'Enter an Israeli mobile number: 05X and 7 more digits, like 050-123-4567.',
  'unknown-phone': "This number isn't registered. Ask an admin to invite you.",
  'not-active': "This account isn't active. If you were invited, open your invite link.",
  'too-many-codes': 'Too many codes were sent to this number. Try again in an hour.',
  'daily-limit': 'Too many codes were sent today. Try again tomorrow, or ask an admin for a sign-in link.',
  'email-unavailable': "Email isn't working right now. Ask an admin for a sign-in link.",
  'invalid-code': 'Enter the 6 digits from the email.',
  'no-code': 'This code has expired or was already used. Send a new one.',
  'too-many-attempts': 'Too many wrong tries. Send a new code.',
  'invalid-email': "That doesn't look like an email address.",
  'link-invalid': 'This link has expired or was already used. Ask an admin for a new one.',
  'invalid-name': `Enter a name, up to ${MAX_NAME_LENGTH} characters.`,
  'invalid-role': "That access level isn't available.",
  'phone-taken': 'Someone else already has this phone number.',
  'not-yourself': "You can't disable yourself or remove your own admin role.",
  'not-found': 'This person no longer exists. Reload the page.',
  disabled: 'This person is disabled. Enable them first.',
  forbidden: 'Only hub admins can do this.',
};

export function errorMessage(failure: Failure): string {
  if (failure.error === 'wrong-code') {
    const left = Number(failure.details.attemptsLeft ?? 0);
    return `That code is wrong. ${left} ${left === 1 ? 'try' : 'tries'} left.`;
  }
  return failureText(failure, MESSAGES);
}

/** The 6-digit code from an email. Phones offer to fill it in from the message. */
export function CodeField({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium">
      Code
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
    </label>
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
