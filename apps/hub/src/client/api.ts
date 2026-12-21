// Calls to the hub's own /api routes.

export type Role = 'member' | 'admin';
export type Membership = { app: string; role: Role };
export type User = { id: number; displayName: string; phone: string; email: string; memberships: Membership[] };

export type Person = {
  id: number;
  displayName: string;
  phone: string;
  email: string | null;
  status: 'invited' | 'active' | 'disabled';
  createdAt: string;
  memberships: Membership[];
};
export type LinkPurpose = 'invite' | 'sign_in';
export type NewLink = { purpose: LinkPurpose; token: string; expiresAt: string };
/** What the admin form sends: each field optional on edit; roles per app, null for no access. */
export type PersonChanges = {
  displayName?: string;
  phone?: string;
  disabled?: boolean;
  roles?: Record<string, Role | null>;
};

/** An API answer: the JSON body on success, otherwise the error code the Worker sent. */
export type BackupInfo = { key: string; takenAt: string; bytes: number };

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

  // One-time links (the /link page).
  checkLink: (token: string) => call<{ purpose: LinkPurpose; displayName: string }>('POST', '/links/check', { token }),
  sendInviteCode: (token: string, email: string) => call<{ email: string }>('POST', '/links/invite/code', { token, email }),
  acceptInvite: (token: string, code: string) => call<{ user: User }>('POST', '/links/invite/accept', { token, code }),
  useSignInLink: (token: string) => call<{ user: User }>('POST', '/links/sign-in', { token }),

  // Admin: people. Writes always send a JSON body; the Worker requires one.
  people: () => call<{ people: Person[] }>('GET', '/admin/people'),
  createPerson: (changes: PersonChanges) => call<{ person: Person; link: NewLink }>('POST', '/admin/people', changes),
  updatePerson: (id: number, changes: PersonChanges) => call<{ person: Person }>('PATCH', `/admin/people/${id}`, changes),
  createLink: (id: number) => call<{ link: NewLink }>('POST', `/admin/people/${id}/link`, {}),
  latestBackup: () => call<{ latest: BackupInfo | null }>('GET', '/admin/backup'),
};
