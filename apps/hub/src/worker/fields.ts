// What people type about a person: their name, phone number and email address. No imports, so the
// create-admin script (scripts/create-admin.ts) can run this file directly under Node.

// Phone numbers are Israeli mobile numbers only: 05X and exactly 7 more digits. They are stored in
// E.164 (+972501234567). People type them in many shapes: 050-123-4567, 0501234567,
// +972 50 123 4567, 00972501234567, and Paybox writes 972-501234567.

const ISRAELI_MOBILE = /^\+9725\d{8}$/;

/** The E.164 form of a typed Israeli mobile number, or null if it isn't one. */
export function normalizePhone(input: string): string | null {
  let s = input.trim().replace(/[\s\-().]/g, '');
  if (s.startsWith('00')) s = `+${s.slice(2)}`;
  else if (s.startsWith('0')) s = `+972${s.slice(1)}`;
  else if (s.startsWith('972')) s = `+${s}`;
  // +972 followed by the local trunk 0, as in +972-050-1234567.
  if (s.startsWith('+9720')) s = `+972${s.slice(5)}`;
  return ISRAELI_MOBILE.test(s) ? s : null;
}

/** el•••@gmail.com: enough for a person to recognise their address, not enough to harvest it. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  const local = email.slice(0, at);
  const shown = local.length > 2 ? local.slice(0, 2) : local.slice(0, 1);
  return `${shown}•••${email.slice(at)}`;
}

export const MAX_NAME_LENGTH = 60;

/** A display name with spaces tidied, or null if it is empty or longer than MAX_NAME_LENGTH. */
export function normalizeName(input: string): string | null {
  const name = input.trim().replace(/\s+/g, ' ');
  return name.length > 0 && name.length <= MAX_NAME_LENGTH ? name : null;
}

// Deliberately loose: one @, no spaces, a dot in the domain. The confirmation code proves the rest.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** An email address trimmed and lower-cased, or null if it doesn't look like one. */
export function normalizeEmail(input: string): string | null {
  const email = input.trim().toLowerCase();
  return email.length <= 254 && EMAIL.test(email) ? email : null;
}
