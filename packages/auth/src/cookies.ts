// The session cookie that every app of a community shares (docs/DESIGN.md §5).

export const SESSION_COOKIE = 'merhavia_session';

/** Sessions last one year per device. */
export const SESSION_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

/**
 * `Set-Cookie` value that signs this device in. It has no Domain, so it belongs to one community's
 * address: every app there sees it, and no other community's address does.
 */
export function sessionCookie(token: string): string {
  return serialize(token, SESSION_MAX_AGE_SECONDS);
}

/** `Set-Cookie` value that removes the session cookie. */
export function expiredSessionCookie(): string {
  return serialize('', 0);
}

function serialize(value: string, maxAgeSeconds: number): string {
  return `${SESSION_COOKIE}=${value}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=Lax`;
}

/** The value of cookie `name` in a `Cookie` request header, if present. */
export function readCookie(header: string | null | undefined, name: string): string | undefined {
  for (const pair of (header ?? '').split(';')) {
    const eq = pair.indexOf('=');
    if (eq !== -1 && pair.slice(0, eq).trim() === name) return pair.slice(eq + 1).trim();
  }
  return undefined;
}
