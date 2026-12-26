import { APPS, type Role } from '@merhavia/auth';
import { apiCaller, failureText, type Failure } from '@merhavia/ui';
import type { Access, EventDates, EventDetails, EventSource, EventStatus, SpaceEvent } from '../shared/events';
import type { EventType, Household, Settings } from '../shared/settings';
import { texts } from '../shared/texts';

// Calls to the Events app's own API.

/** Who is signed in. A system admin is always a community admin too. */
export type Me = { id: number; displayName: string; isSystemAdmin: boolean; isCommunityAdmin: boolean };

/** `guests`, how many people are on the guest list, is there only for those who can manage it. */
export type Space = { id: number; name: string; canManage: boolean; guests?: number };

/** Someone on the space's guest list, or who could be added to it (`role` is null). */
export type SpacePerson = {
  id: number;
  displayName: string;
  /** Null for those who aren't on the list. */
  phone: string | null;
  phoneEnd: string;
  role: Role | null;
  access: Access;
};

/** `defaults` are the settings it was copied with; null if it isn't a copy. */
export type Template = {
  id: number;
  name: string;
  type: EventType;
  settings: Settings;
  defaults: Settings | null;
  hidden: boolean;
};

/** What a new event in a space can start from. `lastEvent` is null until the space has had one. */
export type NewEventChoices = { space: Space; lastEvent: SpaceEvent | null; templates: Template[]; common: Template[] };

const call = apiCaller(`${APPS.events.path}/api`);

export const api = {
  me: () => call<Me>('GET', '/me'),

  /** What is coming up in every space this person is in, soonest first. */
  events: () => call<{ events: SpaceEvent[] }>('GET', '/events'),
  pastEvents: () => call<{ events: SpaceEvent[] }>('GET', '/events/past'),
  event: (id: number) => call<EventDetails>('GET', `/events/${id}`),
  spaceEvents: (spaceId: number) => call<{ upcoming: SpaceEvent[]; past: SpaceEvent[] }>('GET', `/spaces/${spaceId}/events`),
  newEventChoices: (spaceId: number) => call<NewEventChoices>('GET', `/spaces/${spaceId}/new-event`),
  createEvent: (spaceId: number, from: EventSource, dates: EventDates, settings: Settings) =>
    call<{ event: SpaceEvent }>('POST', `/spaces/${spaceId}/events`, { from, ...dates, settings }),
  updateEvent: (id: number, dates: EventDates, settings: Settings) =>
    call<{ event: SpaceEvent }>('PATCH', `/events/${id}`, { ...dates, settings }),
  setEventStatus: (id: number, status: EventStatus) => call<{ event: SpaceEvent }>('PUT', `/events/${id}/status`, { status }),

  /** Registers someone, changes how many are coming with them, or registers them again after they cancelled. */
  register: (eventId: number, userId: number, { adults, children }: Household) =>
    call<EventDetails>('PUT', `/events/${eventId}/registrations/${userId}`, { adults, children }),
  cancelRegistration: (eventId: number, userId: number) =>
    call<EventDetails>('DELETE', `/events/${eventId}/registrations/${userId}`, {}),

  spaces: () => call<{ spaces: Space[] }>('GET', '/spaces'),
  createSpace: (name: string) => call<{ space: Space }>('POST', '/spaces', { name }),
  space: (id: number) => call<{ space: Space }>('GET', `/spaces/${id}`),
  renameSpace: (id: number, name: string) => call<{ space: Space }>('PATCH', `/spaces/${id}`, { name }),
  people: (spaceId: number) => call<{ people: SpacePerson[] }>('GET', `/spaces/${spaceId}/people`),
  setRole: (spaceId: number, userId: number, role: Role | null) =>
    call<{ person: SpacePerson }>('PUT', `/spaces/${spaceId}/people/${userId}`, { role }),

  commonTemplates: () => call<{ templates: Template[] }>('GET', '/templates'),
  createTemplate: (type: EventType, name: string, settings: Settings) =>
    call<{ template: Template }>('POST', '/templates', { type, name, settings }),
  updateTemplate: (id: number, changes: { name?: string; settings?: Settings; hidden?: boolean }) =>
    call<{ template: Template }>('PATCH', `/templates/${id}`, changes),
  /** The space's own templates, and the common ones it can copy. */
  spaceTemplates: (spaceId: number) =>
    call<{ space: Space; templates: Template[]; common: Template[] }>('GET', `/spaces/${spaceId}/templates`),
  copyTemplate: (spaceId: number, from: number) => call<{ template: Template }>('POST', `/spaces/${spaceId}/templates`, { from }),
};

export const errorMessage = (failure: Failure) => failureText(failure, texts.errors);
