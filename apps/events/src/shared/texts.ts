import { MAX_NAME_LENGTH, type Role } from '@merhavia/auth';
import { counted, day, isolated, money } from '@merhavia/ui/format';
import type { EventStatus } from './events';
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

  events: {
    title: 'Upcoming events',
    pastTitle: 'Past events',
    none: 'No upcoming events.',
    noPast: 'No past events yet.',
    when: (date: string, time: string | null) => (time === null ? day(date) : `${day(date)}, ${time}`),
    status: { draft: 'Draft', open: 'Open', closed: 'Closed', cancelled: 'Cancelled' } satisfies Record<EventStatus, string>,
    toClose: 'Not closed yet',
  },

  event: {
    when: 'When',
    noTime: "The time isn't set yet.",
    where: 'Where',
    price: 'Price',
    registerBy: 'Register by',
    about: 'About',
  },

  // What an event's organizers see on its page.
  organize: {
    title: 'For organizers',
    about: (status: EventStatus, isPast: boolean) => {
      if (status === 'draft') return "Only the organizers see this event. Publish it when it's ready.";
      if (status === 'closed') return 'This event is closed. Reopen it to change something.';
      if (status === 'cancelled') return 'This event was cancelled.';
      if (isPast) return "This event's day has passed. Close it when everything is done.";
      return "This event is open: everyone on the space's guest list sees it.";
    },
    space: 'The event is in',
    publish: 'Publish',
    edit: 'Edit',
    close: 'Close the event',
    cancel: 'Cancel the event',
    reopen: 'Reopen',
    done: (from: EventStatus, to: EventStatus) => {
      if (to === 'draft') return 'The event is a draft again.';
      if (to === 'closed') return 'The event was closed.';
      if (to === 'cancelled') return 'The event was cancelled.';
      return from === 'draft' ? 'The event was published.' : 'The event was reopened.';
    },
    /** What to ask before closing, cancelling or reopening an event. */
    ask: (from: EventStatus, to: EventStatus) => {
      if (to === 'closed') {
        return {
          question: 'Close this event?',
          detail: "It moves to the past events, and can't be changed unless you reopen it.",
          confirm: 'Close the event',
          keep: 'Not now',
        };
      }
      if (to === 'cancelled') {
        return {
          question: 'Cancel this event?',
          detail:
            from === 'draft'
              ? 'It moves to the past events. Nobody but the organizers has seen it.'
              : "It moves to the past events, and members no longer see it. The app doesn't tell them, so let them know.",
          confirm: 'Cancel the event',
          keep: 'Keep it',
        };
      }
      return {
        question: 'Reopen this event?',
        detail: "It can be changed again. If its day hasn't passed, everyone on the guest list sees it.",
        confirm: 'Reopen the event',
        keep: 'Not now',
      };
    },
  },

  eventForm: {
    newTitle: 'New event',
    editTitle: 'Edit the event',
    startFrom: 'Start from',
    startHint: 'It fills in everything below except the dates, and you can change all of it.',
    lastEvent: (title: string, date: string) => `The last event: ${isolated(title)}, ${day(date)}`,
    noStart: "There is no template to start from. Add one on the space's templates page.",
    day: 'Day',
    time: 'Time (optional)',
    registerBy: 'Register by (optional)',
    registerByHint: "The last day to register. Without it, people can register until the end of the event's day.",
    create: 'Create draft',
    creating: 'Creating…',
    createHint: 'Only the organizers see a draft. You publish it on the next page.',
    cantEdit: "This event can't be changed now. If it was closed or cancelled, its organizers can reopen it.",
  },

  spaces: {
    title: 'Your spaces',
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
    rename: 'Rename',
    name: 'Name of the space',
    templates: 'Templates',
    newEvent: 'New event',
    noEvents: 'No upcoming events. Start one with "New event".',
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
    about: 'About (optional)',
    aboutHint: 'What people should know, such as where to park or what to bring.',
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
    'invalid-day': "Pick a day that hasn't passed.",
    'invalid-time': 'Enter a time, like 18:30.',
    'invalid-register-by': "Pick a day that isn't after the event.",
    'invalid-status': 'Someone else changed this event just now. Reload the page.',
    'event-over': 'This event was closed or cancelled. Reopen it to change it.',
    'not-found': "This doesn't exist, or you don't have access to it.",
    forbidden: "You're not allowed to do this. Reload the page.",
    'no-access': 'You no longer have access to Events. Ask an admin to add you.',
  } as Record<string, string>,
};
