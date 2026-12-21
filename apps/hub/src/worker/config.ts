// Settings that differ between local development and the deployed Worker.

/** Raised when the deployed Worker lacks a secret it needs. Answered with 503, not 500. */
export class NotConfiguredError extends Error {}

// Used only under `vite` and in tests. The deployed build drops this branch (import.meta.env.DEV is
// false there), so production must have the AUTH_SECRET Cloudflare secret.
const DEV_AUTH_SECRET = 'local-dev-auth-secret-not-for-production';

export function authSecret(env: Env): string {
  if (env.AUTH_SECRET) return env.AUTH_SECRET;
  if (import.meta.env.DEV) return DEV_AUTH_SECRET;
  throw new NotConfiguredError('The AUTH_SECRET secret is not set');
}
