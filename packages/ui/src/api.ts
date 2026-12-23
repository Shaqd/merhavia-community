/**
 * An API answer: the JSON body on success, otherwise the error code the Worker sent. `details` is that
 * whole error body, for the few errors that say more than their code.
 */
export type Result<T> = { ok: true; data: T } | Failure;
export type Failure = { ok: false; error: string; details: Record<string, unknown> };

/** Makes the function an app's pages call its own API with; `base` is where that API lives. */
export function apiCaller(base: string) {
  return async function call<T>(method: string, path: string, body?: unknown): Promise<Result<T>> {
    try {
      const res = await fetch(`${base}${path}`, {
        method,
        headers: body === undefined ? {} : { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (res.status === 204) return { ok: true, data: undefined as T };
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (res.ok) return { ok: true, data: json as T };
      return { ok: false, error: typeof json.error === 'string' ? json.error : 'internal', details: json };
    } catch {
      return { ok: false, error: 'network', details: {} };
    }
  };
}

// The failures that any app's pages can meet.
const COMMON_MESSAGES: Record<string, string> = {
  'signed-out': 'You were signed out. Reload the page and sign in again.',
  network: "Can't reach the server. Check your connection and try again.",
};

/** What to tell people when a call fails. `messages` holds the app's own texts, by error code. */
export function failureText({ error }: Failure, messages: Record<string, string>): string {
  return messages[error] ?? COMMON_MESSAGES[error] ?? 'Something went wrong. Try again.';
}
