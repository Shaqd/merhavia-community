import type { Role } from '@merhavia/auth';
import { apiCaller } from '@merhavia/ui';

// Calls to the hub's own /api routes.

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

export type BackupInfo = { key: string; takenAt: string; bytes: number };

const call = apiCaller('/api');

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
