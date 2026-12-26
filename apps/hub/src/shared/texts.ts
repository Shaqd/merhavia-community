import { MAX_NAME_LENGTH, type Role } from '@merhavia/auth';
import { counted, isolated, moment } from '@merhavia/ui/format';
import { commonTexts } from '@merhavia/ui/texts';

// Every text the hub shows or sends, so the move to Hebrew changes only this file (docs/DESIGN.md §4). The texts
// every app shares are in packages/ui/src/texts.ts. The Worker uses this file too, so it imports nothing from
// the pages.

const COMMUNITY = commonTexts.community;

const roles: Record<Role, string> = { member: 'member', admin: 'admin' };

function codeFooter(minutes: number): string {
  const time = counted(minutes, { one: '1 minute', other: `${minutes} minutes` });
  return `It expires in ${time}. If you didn't ask for it, ignore this email.`;
}

export const texts = {
  signIn: {
    title: 'Sign in',
    continueTo: (app: string) => `to continue to ${app}`,
    takingYou: (app: string) => `Taking you to ${app}…`,
    phone: 'Phone number',
    submit: 'Sign in',
    differentNumber: 'Use a different number',
  },

  // The 6-digit code sent by email, when signing in and when accepting an invite.
  code: {
    label: 'Code',
    send: 'Send code',
    sending: 'Sending…',
    sentTo: (address: string) =>
      `We sent a 6-digit code to ${isolated(address)}. If you don't see it, check your spam folder.`,
    checking: 'Checking…',
    sendNew: 'Send a new code',
    newSent: 'A new code is on its way.',
    wrong: (left: number) =>
      `That code is wrong. ${counted(left, { one: '1 try', other: `${left} tries` })} left.`,
  },

  link: {
    checking: 'Checking your link…',
    invalidTitle: "This link doesn't work",
    alreadyJoined: (app: string) => `Already joined? Go to ${app}`,
    hi: (name: string) => `Hi, ${isolated(name)}`,
    signsIn: 'This link signs you in on this device. It works once.',
    signIn: 'Sign in',
    signingIn: 'Signing in…',
    welcome: (name: string) => `Welcome, ${isolated(name)}`,
    enterEmail: "Enter your email address. We'll send a code to confirm it, and your sign-in codes will go there too.",
    email: 'Email',
    checkEmail: 'Check your email',
    confirm: 'Confirm',
    differentEmail: 'Use a different email',
  },

  account: {
    title: 'My account',
    systemAdmin: 'system admin',
    yourApps: 'Your apps',
    noApps: 'None yet. An admin can give you access.',
    admin: 'admin',
    managePeople: 'Manage people',
  },

  notFound: {
    title: 'Page not found',
    message: "There's no page here.",
    goHome: 'Go to the home page',
  },

  people: {
    title: 'People',
    back: 'Home',
    adminsOnly: 'Only system admins can manage people.',
    add: 'Add person',
    columns: { name: 'Name', phone: 'Phone', email: 'Email', status: 'Status', access: 'Access' },
    status: { active: 'active', invited: 'invited', disabled: 'disabled' },
    systemAdmin: 'System admin',
    access: (app: string, role: Role) => `${app} ${roles[role]}`,
    edit: 'Edit',
    enabled: (name: string) => `${isolated(name)} is enabled.`,
    disabled: (name: string) => `${isolated(name)} is disabled.`,
  },

  personForm: {
    addTitle: 'Add a person',
    name: 'Name',
    phone: 'Phone number',
    noAccess: 'No access',
    member: 'Member',
    admin: 'Admin',
    systemAdmin: 'System admin: can do everything, in every app',
    notForYourself: '(not for yourself)',
    saving: 'Saving…',
    addAndInvite: 'Add and make invite link',
    save: 'Save',
    newInviteLink: 'New invite link',
    signInLink: 'One-time sign-in link',
    enable: 'Enable',
    disable: 'Disable',
    close: 'Close',
    signInLinkHint:
      "A one-time sign-in link is for when email isn't working. Anyone with it can sign in as this person once, within 24 hours.",
  },

  linkBox: {
    invite: (name: string, expiresAt: string) =>
      `Invite link for ${isolated(name)}, valid until ${moment(expiresAt)}. Send it only to them.`,
    signIn: (name: string, expiresAt: string) =>
      `One-time sign-in link for ${isolated(name)}, valid until ${moment(expiresAt)}. Send it only to them.`,
    leadsTo: 'Leads to (optional)',
    leadsToHint: "Paste an event's address, and they land on it once they are signed in.",
    leadsNowhere: "This isn't a page of Events on this site, so the link won't lead there.",
    label: 'Link',
    copy: 'Copy',
    copied: 'Copied',
    whatsapp: 'Send on WhatsApp',
  },

  backup: {
    none: 'No backups yet. One runs every night at 01:30 UTC.',
    stale: (takenAt: string) =>
      `The last backup is from ${moment(takenAt)}. Backups run nightly, so check the hub Worker's logs (docs/DEPLOY.md).`,
    last: (takenAt: string, kilobytes: number) => `Last backup: ${moment(takenAt)} · ${kilobytes} KB`,
  },

  // What to tell people for each error code the API answers with.
  errors: {
    'invalid-phone': 'Enter an Israeli mobile number: 05X and 7 more digits, like 050-123-4567.',
    'unknown-phone': "This number isn't registered. Ask an admin to invite you.",
    'not-active': "This account isn't active. If you were invited, open your invite link.",
    'too-many-codes': 'Too many codes were sent to this number. Try again in an hour.',
    'daily-limit': 'Too many codes were sent today. Try again tomorrow, or ask an admin for a sign-in link.',
    'email-unavailable': "Email isn't working right now. Ask an admin for a sign-in link.",
    'invalid-code': 'Enter the 6 digits from the email.',
    'no-code': 'This code has expired or was already used. Send a new one.',
    'too-many-attempts': 'Too many wrong tries. Send a new code.',
    'invalid-email': "That doesn't look like an email address.",
    'link-invalid': 'This link has expired or was already used. Ask an admin for a new one.',
    'invalid-name': `Enter a name, up to ${MAX_NAME_LENGTH} characters.`,
    'invalid-role': "That access level isn't available.",
    'phone-taken': 'Someone else already has this phone number.',
    'not-yourself': "You can't disable yourself or remove your own admin role.",
    'not-found': 'This person no longer exists. Reload the page.',
    disabled: 'This person is disabled. Enable them first.',
    forbidden: 'Only system admins can do this.',
  } as Record<string, string>,

  // Emails have no isolating marks: the address and the code stand on their own.
  emails: {
    signInCode: (code: string, minutes: number) => ({
      subject: `Your sign-in code: ${code}`,
      text: `Your ${COMMUNITY} sign-in code is ${code}.\n\n${codeFooter(minutes)}`,
    }),
    confirmEmailCode: (code: string, minutes: number) => ({
      subject: `Your code to confirm your email: ${code}`,
      text: `Your ${COMMUNITY} code is ${code}. Enter it to confirm this email address; your sign-in codes will come here.\n\n${codeFooter(minutes)}`,
    }),
  },

  whatsapp: {
    invite: (name: string, url: string) => `Hi ${name}, here is your link to join ${COMMUNITY}: ${url}`,
    signIn: (name: string, expiresAt: string, url: string) =>
      `Hi ${name}, here is a link to sign in to ${COMMUNITY}. It works once, until ${moment(expiresAt)}: ${url}`,
  },
};
