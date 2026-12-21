// The session cookie every app on the domain shares (docs/DESIGN.md §5).

export const SESSION_COOKIE = 'merhavia_session';

/** Sessions last one year per device. */
export const SESSION_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

/**
 * The cookie's Domain attribute for a request to `host`: the configured parent domain when the host
 * is under it, so every app on that domain sees the cookie. Any other host (localhost, a test host)
 * gets a host-only cookie, which browsers would otherwise reject.
 */
export function cookieDomainFor(host: string, configured: string | undefined): string | undefined {
  if (!configured) return undefined;
  const hostname = host.replace(/:\d+$/, '').toLowerCase();
  const domain = configured.replace(/^\./, '').toLowerCase();
  return hostname === domain || hostname.endsWith(`.${domain}`) ? domain : undefined;
}

/** `Set-Cookie` value that signs this device in. */
export function sessionCookie(token: string, domain: string | undefined): string {
  return serialize(token, SESSION_MAX_AGE_SECONDS, domain);
}

/** `Set-Cookie` value that removes the session cookie. Its Domain must match the one set. */
export function expiredSessionCookie(domain: string | undefined): string {
  return serialize('', 0, domain);
}

function serialize(value: string, maxAgeSeconds: number, domain: string | undefined): string {
  const parts = [
    `${SESSION_COOKIE}=${value}`,
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
  ];
  if (domain) parts.push(`Domain=${domain}`);
  return parts.join('; ');
}

/** The value of cookie `name` in a `Cookie` request header, if present. */
export function readCookie(header: string | null | undefined, name: string): string | undefined {
  for (const pair of (header ?? '').split(';')) {
    const eq = pair.indexOf('=');
    if (eq !== -1 && pair.slice(0, eq).trim() === name) return pair.slice(eq + 1).trim();
  }
  return undefined;
}
