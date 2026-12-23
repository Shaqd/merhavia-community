import { APPS } from '@merhavia/auth';

// The addresses of this app's pages, for links. App.tsx picks the page for an address.

export const HOME = APPS.events.path;
export const COMMON_TEMPLATES = `${HOME}/templates`;
export const spacePath = (id: number) => `${HOME}/spaces/${id}`;
export const spaceTemplatesPath = (id: number) => `${spacePath(id)}/templates`;
