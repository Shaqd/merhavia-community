import type { Context } from 'hono';

/**
 * The JSON body as a record of strings, or null if the request isn't JSON. Requiring the JSON
 * content type also blocks cross-site form posts: a browser can't send it from another site
 * without a CORS preflight, which these routes never allow.
 */
export async function readJsonBody(c: Context): Promise<Record<string, unknown> | null> {
  if (!c.req.header('content-type')?.toLowerCase().startsWith('application/json')) return null;
  const body: unknown = await c.req.json().catch(() => null);
  return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
}

export function stringField(body: Record<string, unknown>, name: string): string | null {
  const value = body[name];
  return typeof value === 'string' ? value : null;
}
