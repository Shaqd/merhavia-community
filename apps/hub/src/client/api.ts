// Calls to the hub's own /api routes.

export type Membership = { app: string; role: 'member' | 'admin' };
export type User = { id: number; displayName: string; phone: string; email: string; memberships: Membership[] };

/** An API answer: the JSON body on success, otherwise the error code the Worker sent. */
export type Result<T> = { ok: true; data: T } | { ok: false; error: string; attemptsLeft?: number };

async function call<T>(method: string, path: string, body?: unknown): Promise<Result<T>> {
  try {
    const res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 204) return { ok: true, data: undefined as T };
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok) return { ok: true, data: json as T };
    return {
      ok: false,
      error: typeof json.error === 'string' ? json.error : 'internal',
      attemptsLeft: typeof json.attemptsLeft === 'number' ? json.attemptsLeft : undefined,
    };
  } catch {
    return { ok: false, error: 'network' };
  }
}

export const api = {
  session: () => call<{ user: User }>('GET', '/session'),
  requestCode: (phone: string) => call<{ maskedEmail: string }>('POST', '/sign-in/code', { phone }),
  verifyCode: (phone: string, code: string) => call<{ user: User }>('POST', '/sign-in/verify', { phone, code }),
  signOut: () => call<void>('DELETE', '/session'),
};
