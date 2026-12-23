import { APPS, MAX_NAME_LENGTH, type Role } from '@merhavia/auth';
import { apiCaller, failureText, type Failure } from '@merhavia/ui';

// Calls to the Events app's own API.

/** Who is signed in. Community admins have the role 'admin' in the Events app, given on the hub. */
export type Me = { id: number; displayName: string; isCommunityAdmin: boolean };

/** `guests`, how many people are on the guest list, is there only for those who can manage it. */
export type Space = { id: number; name: string; canManage: boolean; guests?: number };

/** Someone on the space's guest list, or who could be added to it (`role` is null). */
export type SpacePerson = {
  id: number;
  displayName: string;
  phoneEnd: string;
  role: Role | null;
  access: 'active' | 'invited' | 'none';
};

const call = apiCaller(`${APPS.events.path}/api`);

export const api = {
  me: () => call<Me>('GET', '/me'),
  spaces: () => call<{ spaces: Space[] }>('GET', '/spaces'),
  createSpace: (name: string) => call<{ space: Space }>('POST', '/spaces', { name }),
  space: (id: number) => call<{ space: Space }>('GET', `/spaces/${id}`),
  renameSpace: (id: number, name: string) => call<{ space: Space }>('PATCH', `/spaces/${id}`, { name }),
  people: (spaceId: number) => call<{ people: SpacePerson[] }>('GET', `/spaces/${spaceId}/people`),
  setRole: (spaceId: number, userId: number, role: Role | null) =>
    call<{ person: SpacePerson }>('PUT', `/spaces/${spaceId}/people/${userId}`, { role }),
};

// What to tell people for each error code the API answers with.
const MESSAGES: Record<string, string> = {
  'invalid-name': `Enter a name, up to ${MAX_NAME_LENGTH} characters.`,
  'not-found': "This doesn't exist, or you don't have access to it.",
  forbidden: "You're not allowed to do this. Reload the page.",
  'no-access': 'You no longer have access to Events. Ask an admin to add you.',
};

export const errorMessage = (failure: Failure) => failureText(failure, MESSAGES);
