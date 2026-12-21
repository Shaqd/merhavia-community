// Phone numbers are stored in E.164 (+972501234567). People type them in many shapes:
// 050-123-4567, 0501234567, +972 50 123 4567, 00972501234567, and Paybox writes 972-501234567.

const E164 = /^\+[1-9]\d{7,14}$/;

/** The E.164 form of a typed phone number, or null if it isn't one. Local numbers are Israeli. */
export function normalizePhone(input: string): string | null {
  let s = input.trim().replace(/[\s\-().]/g, '');
  if (s.startsWith('00')) s = `+${s.slice(2)}`;
  else if (s.startsWith('0')) s = `+972${s.slice(1)}`;
  else if (s.startsWith('972')) s = `+${s}`;
  // +972 followed by the local trunk 0, as in +972-050-1234567.
  if (s.startsWith('+9720')) s = `+972${s.slice(5)}`;
  return E164.test(s) ? s : null;
}

/** el•••@gmail.com: enough for a person to recognise their address, not enough to harvest it. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  const local = email.slice(0, at);
  const shown = local.length > 2 ? local.slice(0, 2) : local.slice(0, 1);
  return `${shown}•••${email.slice(at)}`;
}
