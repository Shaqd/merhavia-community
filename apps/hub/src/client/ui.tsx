import { useEffect, useState, type ReactNode } from 'react';
import type { Result } from './api';

// Small pieces shared by the hub's pages: styles, error text, the code field and in-app links.

export const PRIMARY = 'rounded bg-stone-900 px-4 py-2 font-medium text-white disabled:opacity-60';
export const SECONDARY = 'rounded border border-stone-300 px-4 py-2 text-sm disabled:opacity-60';
export const LINK = 'text-stone-700 underline disabled:opacity-60';
export const INPUT = 'rounded border border-stone-300 px-3 py-2 text-base font-normal';
export const CARD = 'mx-auto mt-6 max-w-sm rounded-lg border border-stone-200 bg-white p-5';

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
  'invalid-name': 'Enter a name, up to 60 characters.',
  'invalid-role': "That access level isn't available.",
  'phone-taken': 'Someone else already has this phone number.',
  'not-yourself': "You can't disable yourself or remove your own admin role.",
  'not-found': 'This person no longer exists. Reload the page.',
  disabled: 'This person is disabled. Enable them first.',
  'signed-out': 'You were signed out. Reload the page and sign in again.',
  forbidden: 'Only hub admins can do this.',
  network: "Can't reach the server. Check your connection and try again.",
};

export function errorMessage(result: Extract<Result<unknown>, { ok: false }>): string {
  if (result.error === 'wrong-code') {
    const left = result.attemptsLeft ?? 0;
    return `That code is wrong. ${left} ${left === 1 ? 'try' : 'tries'} left.`;
  }
  return MESSAGES[result.error] ?? 'Something went wrong. Try again.';
}

export function ErrorText({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="text-sm text-red-700">
      {text}
    </p>
  ) : null;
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

// The hub's pages are picked by URL path. No router library: pushState and popstate are enough.

export function navigate(path: string, { replace = false } = {}): void {
  if (replace) history.replaceState(null, '', path);
  else history.pushState(null, '', path);
  dispatchEvent(new PopStateEvent('popstate'));
}

export function usePath(): string {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const update = () => setPath(location.pathname);
    addEventListener('popstate', update);
    return () => removeEventListener('popstate', update);
  }, []);
  return path;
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

/** A link to another hub page that changes the page without reloading it. */
export function PageLink({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  return (
    <a
      href={to}
      className={className}
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab etc.
        e.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}
