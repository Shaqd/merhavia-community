import { commonTexts } from './texts';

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

/** What to tell people when a call fails. `messages` holds the app's own texts, by error code. */
export function failureText({ error }: Failure, messages: Record<string, string>): string {
  return messages[error] ?? commonTexts.errors[error] ?? commonTexts.unknownError;
}

/**
 * Where a form shows what went wrong: `on(field)` is the text for one field, and `rest` is what isn't about any
 * of them. `fields` says which field each error code is about, and `text` writes the message. A form that shows
 * only some of those fields lists them in `shown`, so that an error about another one goes to `rest`.
 */
export function formErrors<F extends string>(
  failure: Failure | null,
  fields: Record<string, F>,
  text: (failure: Failure) => string,
  shown: readonly F[] = Object.values(fields),
): { on: (field: F) => string | null; rest: string | null } {
  if (failure === null) return { on: () => null, rest: null };
  const about = shown.find((field) => field === fields[failure.error]);
  const message = text(failure);
  return { on: (field) => (field === about ? message : null), rest: about === undefined ? message : null };
}
