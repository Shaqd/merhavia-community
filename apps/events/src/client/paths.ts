import { APPS } from '@merhavia/auth';

// The addresses of this app's pages, for links. App.tsx picks the page for an address.

export const HOME = APPS.events.path;
export const PAST = `${HOME}/past`;
export const eventPath = (id: number) => `${HOME}/${id}`;
/** A file, not a page: the event for a calendar. */
export const calendarPath = (id: number) => `${HOME}/api/events/${id}/calendar`;
export const editEventPath = (id: number) => `${eventPath(id)}/edit`;
export const spacePath = (id: number) => `${HOME}/spaces/${id}`;
export const newEventPath = (spaceId: number) => `${spacePath(spaceId)}/new`;
export const spaceTemplatesPath = (id: number) => `${spacePath(id)}/templates`;
