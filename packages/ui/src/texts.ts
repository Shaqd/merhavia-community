import type { AppId } from '@merhavia/auth';

// The texts of the pieces every app shares. Each app's own are in its src/shared/texts.ts (docs/DESIGN.md §4).
// Workers use this file too, as @merhavia/ui/texts, so it imports nothing from React.

const apps: Record<AppId, string> = { hub: 'Community hub', events: 'Events' };

export const commonTexts = {
  community: 'Merhavia Community',
  apps,

  loading: 'Loading…',
  tryAgain: 'Try again',
  undo: 'Undo',
  oneLess: 'One less',
  oneMore: 'One more',

  menu: {
    account: 'My account',
    people: 'People',
    commonTemplates: 'Common templates',
    signOut: 'Sign out',
    signingOut: 'Signing out…',
    signOutFailed: "Couldn't sign out. Try again.",
  },

  // The failures that any app's pages can meet, by error code.
  errors: {
    'signed-out': 'You were signed out. Reload the page and sign in again.',
    network: "Can't reach the server. Check your connection and try again.",
  } as Record<string, string>,
  unknownError: 'Something went wrong. Try again.',
};
