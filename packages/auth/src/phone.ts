// No imports, so the apps' scripts can run this file directly under Node.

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
