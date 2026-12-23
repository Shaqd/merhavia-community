// The rule for the names people type, of a person or of anything else. No imports, so the hub's
// create-admin script can run this file directly under Node.

export const MAX_NAME_LENGTH = 60;

/** A name with its spaces tidied, or null if it isn't text, is empty, or is longer than MAX_NAME_LENGTH. */
export function normalizeName(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const name = input.trim().replace(/\s+/g, ' ');
  return name.length > 0 && name.length <= MAX_NAME_LENGTH ? name : null;
}
