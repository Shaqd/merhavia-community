import { toHex } from '@merhavia/auth';

const encoder = new TextEncoder();

/** A uniformly random 6-digit code, leading zeros kept. */
export function randomCode(): string {
  // Reject the top sliver of the 32-bit range so every code is equally likely.
  const limit = 2 ** 32 - (2 ** 32 % 1_000_000);
  const value = new Uint32Array(1);
  do crypto.getRandomValues(value);
  while (value[0]! >= limit);
  return String(value[0]! % 1_000_000).padStart(6, '0');
}

/**
 * What hub_login_codes stores instead of the code: an HMAC keyed by AUTH_SECRET over the person,
 * the purpose and the code. Without the secret, a copy of the table doesn't reveal any code.
 */
export async function codeHash(secret: string, userId: number, purpose: string, code: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(`${userId}:${purpose}:${code}`)));
}

/** Compares two hashes in constant time, so timing doesn't leak how much of a guess matched. */
export function sameHash(a: string, b: string): boolean {
  const x = encoder.encode(a);
  const y = encoder.encode(b);
  return x.byteLength === y.byteLength && crypto.subtle.timingSafeEqual(x, y);
}
