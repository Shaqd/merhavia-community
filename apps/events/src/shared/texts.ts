import { MAX_NAME_LENGTH, type Role } from '@merhavia/auth';
import { counted, isolated, money } from '@merhavia/ui/format';
import type { EventType, Extra, Price } from './settings';

// Every text of the Events app that people read, by page, so that the move to Hebrew is one file
// (docs/DESIGN.md §4). The texts of the pieces every app shares are in packages/ui/src/texts.ts.

const eventTypes: Record<EventType, { name: string; about: string }> = {
  shared_bbq: { name: 'Shared BBQ', about: 'The organizers buy the food for everyone.' },
  byo_bbq: { name: 'Bring-your-own BBQ', about: 'Each family brings its own food.' },
};

/** The labels of the settings that only some types have. */
const extras: Record<Extra, string> = { grills: 'Grills the organizers supply' };

const priceKinds: Record<Price['kind'], string> = {
  free: 'Free',
  fixed: 'Fixed, for each registration',
  per_person: 'Per person',
};

export function priceText(price: Price): string {
  switch (price.kind) {
    case 'free':
      return 'Free';
    case 'fixed':
      return `${money(price.amount)} for each registration`;
    case 'per_person':
      return `${money(price.adult)} per adult, ${price.child === 0 ? 'children free' : `${money(price.child)} per child`}`;
  }
}

export const texts = {
  eventTypes,
  extras,

  signIn: {
    title: 'Sign in',
    explanation: 'You sign in once on the community hub, with your phone number, and it brings you back here.',
    button: 'Sign in',
  },

  noAccess: {
    title: (name: string) => `Hi, ${isolated(name)}`,
    explanation: "You don't have access to Events yet. Ask an admin to add you.",
    toHub: 'Go to the community hub',
  },

  notFound: {
    title: 'Page not found',
    toEvents: 'Go to Events',
  },

  // What the forms of more than one page say.
  form: {
    save: 'Save',
    saving: 'Saving…',
    cancel: 'Cancel',
  },

  spaces: {
    title: 'Event spaces',
    noneForAdmin: 'No event spaces yet. Create the first one below, e.g. "Adults BBQ".',
    none: "You're not in any event space yet. An admin can add you.",
    people: (count: number) => counted(count, { one: '1 person', other: `${count} people` }),
    newName: 'New event space',
    newExample: 'Adults BBQ',
    newHint: "One group's events, with its own guest list, admins and history.",
    create: 'Create',
    creating: 'Creating…',
  },

  space: {
    back: 'All spaces',
    rename: 'Rename',
    name: 'Name of the space',
    templates: 'Templates',
    noEvents: 'No events yet.',
  },

  guests: {
    title: (count: number) => `Guest list (${count})`,
    about: 'They see this space and its events.',
    nobody: 'Nobody yet.',
    add: 'Add',
    addTitle: 'Add people',
    addAbout: 'Someone missing? A system admin gives them access to Events first.',
    everyoneAdded: 'Everyone with access to Events is on the list.',
    search: 'Search by name',
    notFound: 'Nobody by that name.',
    phoneEnd: (digits: string) => `(phone ends in ${digits})`,
    spaceAdmin: 'space admin',
    invited: "hasn't signed up yet",
    noAccess: 'no access to Events',
    makeAdmin: 'Make admin',
    removeAdmin: 'Remove as admin',
    remove: 'Remove',
    /** What a button in someone's row is called by a screen reader. */
    actionFor: (action: string, name: string) => `${action}: ${isolated(name)}`,
    /** Says what a change of someone's role did; null is not on the list. */
    changed: (name: string, from: Role | null, to: Role | null) => {
      if (to === null) return `${isolated(name)} was removed from the guest list.`;
      if (to === 'admin') return `${isolated(name)} is now a space admin.`;
      if (from === 'admin') return `${isolated(name)} is no longer a space admin.`;
      return `${isolated(name)} was added to the guest list.`;
    },
  },

  templates: {
    title: 'Templates',
    about: "An event starts as a copy of one of these. Changing a template doesn't change events made from it.",
    backToSpace: 'The space',
    commonTitle: 'Common templates',
    commonAbout:
      "Starting points for new events. Each space copies the ones it needs, and changing one here doesn't change those copies. Only system admins see this page.",
    none: 'No templates yet. Add the first one below.',
    hidden: 'hidden',
    summary: (type: EventType, price: Price) => `${eventTypes[type].name} · ${priceText(price)}`,
    edit: 'Edit',
    editFor: (name: string) => `Edit: ${isolated(name)}`,
    newOfType: 'New template of type',
    start: 'Start',
    addCopy: 'Add a copy of',
    copy: 'Copy',
    commonGroup: 'Common templates',
    ownGroup: "This space's templates",

    newTitle: 'New template',
    typeLine: (type: EventType) => `${eventTypes[type].name}. ${eventTypes[type].about}`,
    name: 'Template name',
    reset: 'Reset to defaults',
    resetAbout: 'The defaults are the settings this template had when it was copied.',
    hide: 'Hide',
    showAgain: 'Show again',
    close: 'Close',
    visibilityChanged: (name: string, isHidden: boolean) =>
      isHidden ? `${isolated(name)} is now hidden.` : `${isolated(name)} is shown again.`,
  },

  settings: {
    title: 'Event title',
    location: 'Location (optional)',
    price: 'Price',
    priceKinds,
    amount: 'Amount (₪)',
    adult: 'Adult (₪)',
    child: 'Child (₪)',
  },

  // What to tell people for each error code the API answers with.
  errors: {
    'invalid-name': `Enter a name, up to ${MAX_NAME_LENGTH} characters.`,
    'invalid-title': `Enter an event title, up to ${MAX_NAME_LENGTH} characters.`,
    'invalid-price': 'Check the price: use Free if there is nothing to pay.',
    'not-found': "This doesn't exist, or you don't have access to it.",
    forbidden: "You're not allowed to do this. Reload the page.",
    'no-access': 'You no longer have access to Events. Ask an admin to add you.',
  } as Record<string, string>,
};
