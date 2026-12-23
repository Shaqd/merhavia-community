// What every app's Worker reads from a request.

/**
 * Whether the request says its body is JSON. Requiring that of a write blocks cross-site form posts:
 * a browser can't send this content type from another site without a CORS preflight, which our APIs
 * never allow.
 */
export function isJsonRequest(request: Request): boolean {
  return request.headers.get('content-type')?.toLowerCase().startsWith('application/json') ?? false;
}

/** The JSON body as a record, or null if the request isn't JSON or the body isn't an object. */
export async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  if (!isJsonRequest(request)) return null;
  const body: unknown = await request.json().catch(() => null);
  return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
}

/** A row id from the URL, or null if it can't be one. */
export function idParam(param: string): number | null {
  return /^[1-9]\d{0,9}$/.test(param) ? Number(param) : null;
}
