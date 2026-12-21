// Session tokens: 32 random bytes in the cookie, their SHA-256 in hub_sessions. One-time links use
// the same tokens.
// No imports: apps/hub/scripts/create-admin.ts runs this file directly under Node.

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** A new random session token, base64url without padding (43 characters). */
export function newSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

/** True if `token` has the shape newSessionToken makes; anything else is not looked up. */
export function isSessionToken(token: string): boolean {
  return TOKEN_PATTERN.test(token);
}

/** Hex SHA-256 of a token: what hub_sessions stores. */
export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return toHex(digest);
}

export function toHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}
