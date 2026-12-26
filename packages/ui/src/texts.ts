import type { AppId } from '@merhavia/auth';

// The texts of the pieces every app shares. Each app's own are in its src/shared/texts.ts (docs/DESIGN.md §4).
// Workers use this file too, as @merhavia/ui/texts, so it imports nothing from React.

// Sentences put ל straight before an app's name, as in "עוברים לאירועים".
const apps: Record<AppId, string> = { hub: 'החשבון שלי', events: 'אירועים' };

export const commonTexts = {
  community: 'קהילת מרחביה',
  apps,

  loading: 'טוענים…',
  tryAgain: 'ניסיון נוסף',
  undo: 'ביטול הפעולה',
  oneLess: 'אחד פחות',
  oneMore: 'אחד יותר',

  menu: {
    account: 'החשבון שלי',
    people: 'אנשים',
    commonTemplates: 'תבניות בסיס',
    signOut: 'יציאה',
    signingOut: 'יוצאים…',
    signOutFailed: 'היציאה לא הצליחה. נסו שוב.',
  },

  // The failures that any app's pages can meet, by error code.
  errors: {
    'signed-out': 'אתם כבר לא מחוברים. רעננו את הדף והיכנסו שוב.',
    network: 'אין תקשורת עם האתר. בדקו את החיבור לאינטרנט ונסו שוב.',
  } as Record<string, string>,
  unknownError: 'משהו השתבש. נסו שוב.',
};
