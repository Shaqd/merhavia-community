import { MAX_NAME_LENGTH, type Role } from '@merhavia/auth';
import { counted, day, isolated, money } from '@merhavia/ui/format';
import type { EventStatus } from './events';
import type { EventType, Extra, Price } from './settings';

// Every text of the Events app that people read, in Hebrew, by page. docs/DESIGN.md §4 has the words to use: a space
// is "קבוצה", for example, and a closed event is "סוכם". The texts of the pieces every app shares are in
// packages/ui/src/texts.ts.

const eventTypes: Record<EventType, { name: string; about: string }> = {
  shared_bbq: { name: 'על האש: קונים ביחד', about: 'המארגנים קונים את האוכל לכולם.' },
  byo_bbq: { name: 'על האש: כל משפחה מביאה', about: 'מביאים את האוכל מהבית, בלי קנייה משותפת.' },
};

/** The labels of the settings that only some types have. */
const extras: Record<Extra, string> = { grills: 'גרילים שהמארגנים מביאים' };

const priceKinds: Record<Price['kind'], string> = {
  free: 'חינם',
  fixed: 'מחיר קבוע למשפחה',
  per_person: 'לפי מספר האנשים',
};

export function priceText(price: Price): string {
  switch (price.kind) {
    case 'free':
      return 'חינם';
    case 'fixed':
      return `${money(price.amount)} למשפחה`;
    case 'per_person':
      return `${money(price.adult)} למבוגר, ${price.child === 0 ? 'ילדים חינם' : `${money(price.child)} לילד`}`;
  }
}

export const texts = {
  eventTypes,
  extras,

  signIn: {
    title: 'כניסה',
    explanation: 'כדי להמשיך, נכנסים עם מספר הטלפון. אחרי הכניסה תחזרו לדף הזה.',
    button: 'כניסה',
  },

  noAccess: {
    title: (name: string) => `שלום, ${isolated(name)}`,
    explanation: 'עדיין אין לכם גישה לאירועים. בקשו ממנהלי המערכת להוסיף אתכם.',
    toHub: 'לחשבון שלי',
  },

  notFound: {
    title: 'הדף לא נמצא',
    toEvents: 'לאירועים',
  },

  // What the forms of more than one page say.
  form: {
    save: 'שמירה',
    saving: 'שומרים…',
    cancel: 'ביטול',
  },

  events: {
    title: 'אירועים קרובים',
    pastTitle: 'אירועים קודמים',
    none: 'אין אירועים קרובים.',
    noPast: 'אין עדיין אירועים קודמים.',
    when: (date: string, time: string | null) => (time === null ? day(date) : `${day(date)} בשעה ${time}`),
    status: { draft: 'טיוטה', open: 'פתוח', closed: 'סוכם', cancelled: 'בוטל' } satisfies Record<EventStatus, string>,
    toClose: 'ממתין לסיכום',
  },

  event: {
    when: 'מתי',
    noTime: 'השעה עוד לא נקבעה.',
    where: 'איפה',
    price: 'מחיר',
    registerBy: 'הרשמה עד',
    about: 'פרטים',
  },

  // What an event's organizers see on its page.
  organize: {
    title: 'למארגנים',
    about: (status: EventStatus, isPast: boolean) => {
      if (status === 'draft') return 'רק המארגנים רואים את האירוע. כשהוא מוכן, פרסמו אותו.';
      if (status === 'closed') return 'האירוע סוכם. כדי לשנות משהו, פתחו אותו מחדש.';
      if (status === 'cancelled') return 'האירוע בוטל.';
      if (isPast) return 'יום האירוע עבר. כשהכול מסודר, סכמו אותו.';
      return 'האירוע פורסם, וכל חברי הקבוצה רואים אותו.';
    },
    space: 'האירוע של הקבוצה',
    publish: 'פרסום',
    edit: 'עריכה',
    close: 'סיכום האירוע',
    cancel: 'ביטול האירוע',
    reopen: 'פתיחה מחדש',
    done: (from: EventStatus, to: EventStatus) => {
      if (to === 'draft') return 'האירוע חזר להיות טיוטה.';
      if (to === 'closed') return 'האירוע סוכם.';
      if (to === 'cancelled') return 'האירוע בוטל.';
      return from === 'draft' ? 'האירוע פורסם.' : 'האירוע נפתח מחדש.';
    },
    /** What to ask before closing, cancelling or reopening an event. */
    ask: (from: EventStatus, to: EventStatus) => {
      if (to === 'closed') {
        return {
          question: 'לסכם את האירוע?',
          detail: 'הוא יעבור לאירועים הקודמים, ויהיה אפשר לשנות אותו רק אחרי פתיחה מחדש.',
          confirm: 'סיכום האירוע',
          keep: 'לא עכשיו',
        };
      }
      if (to === 'cancelled') {
        return {
          question: 'לבטל את האירוע?',
          detail:
            from === 'draft'
              ? 'הוא יעבור לאירועים הקודמים. רק המארגנים ראו אותו.'
              : 'הוא יעבור לאירועים הקודמים, וחברי הקבוצה לא יראו אותו יותר. האתר לא מודיע להם, אז ספרו להם בעצמכם.',
          confirm: 'ביטול האירוע',
          keep: 'להשאיר את האירוע',
        };
      }
      return {
        question: 'לפתוח את האירוע מחדש?',
        detail: 'יהיה אפשר לשנות אותו שוב. אם היום שלו עוד לא עבר, כל חברי הקבוצה יראו אותו.',
        confirm: 'פתיחה מחדש',
        keep: 'לא עכשיו',
      };
    },
  },

  eventForm: {
    newTitle: 'אירוע חדש',
    editTitle: 'עריכת האירוע',
    startFrom: 'על בסיס',
    startHint: 'הבחירה ממלאת את כל השדות חוץ מהתאריכים, ואפשר לשנות הכול.',
    lastEvent: (title: string, date: string) => `האירוע האחרון: ${isolated(title)}, ${day(date)}`,
    noStart: 'אין תבנית להתחיל ממנה. הוסיפו אחת בדף התבניות של הקבוצה.',
    day: 'תאריך',
    time: 'שעה (לא חובה)',
    registerBy: 'הרשמה עד (לא חובה)',
    registerByHint: 'היום האחרון להרשמה. בלי תאריך, אפשר להירשם עד סוף יום האירוע.',
    create: 'יצירת טיוטה',
    creating: 'יוצרים…',
    createHint: 'רק המארגנים רואים טיוטה. בדף הבא אפשר לפרסם אותה.',
    cantEdit: 'אי אפשר לשנות את האירוע עכשיו. אם הוא סוכם או בוטל, המארגנים יכולים לפתוח אותו מחדש.',
  },

  spaces: {
    title: 'הקבוצות שלכם',
    noneForAdmin: 'אין עדיין קבוצות. צרו כאן למטה את הראשונה, למשל ״על האש מבוגרים״.',
    none: 'אתם עדיין לא באף קבוצה. המארגנים יכולים להוסיף אתכם.',
    people: (count: number) => counted(count, { one: 'אדם אחד', two: 'שני אנשים', other: `${count} אנשים` }),
    newName: 'קבוצה חדשה',
    newExample: 'על האש מבוגרים',
    newHint: 'לכל קבוצה יש אירועים, חברים, מארגנים והיסטוריה משלה.',
    create: 'יצירה',
    creating: 'יוצרים…',
  },

  space: {
    rename: 'שינוי השם',
    name: 'שם הקבוצה',
    templates: 'תבניות',
    newEvent: 'אירוע חדש',
    noEvents: 'אין אירועים קרובים. אפשר ליצור אחד בכפתור ״אירוע חדש״.',
  },

  guests: {
    title: (count: number) => `חברי הקבוצה (${count})`,
    about: 'הם רואים את הקבוצה ואת האירועים שלה.',
    nobody: 'עדיין אין כאן אף אחד.',
    add: 'הוספה',
    addTitle: 'הוספת חברים',
    addAbout: 'מישהו חסר ברשימה? קודם מנהלי המערכת נותנים גישה לאירועים.',
    everyoneAdded: 'כל מי שיש להם גישה לאירועים כבר בקבוצה.',
    search: 'חיפוש לפי שם',
    notFound: 'אין אף אחד בשם הזה.',
    phoneEnd: (digits: string) => `(טלפון שנגמר ב־${digits})`,
    spaceAdmin: 'מארגן/ת',
    invited: 'טרם הצטרף/ה',
    noAccess: 'אין גישה לאירועים',
    makeAdmin: 'מינוי למארגן/ת',
    removeAdmin: 'ביטול המינוי',
    remove: 'הסרה',
    /** What a button in someone's row is called by a screen reader. */
    actionFor: (action: string, name: string) => `${action}: ${isolated(name)}`,
    /** Says what a change of someone's role did; null is not on the list. Says nothing in "he" or "she". */
    changed: (name: string, from: Role | null, to: Role | null) => {
      if (to === null) return `${isolated(name)} כבר לא בקבוצה.`;
      if (to === 'admin') return `${isolated(name)} עכשיו מארגן/ת בקבוצה.`;
      if (from === 'admin') return `${isolated(name)} כבר לא מארגן/ת בקבוצה.`;
      return `${isolated(name)} עכשיו בקבוצה.`;
    },
  },

  templates: {
    title: 'תבניות',
    about: 'כל אירוע מתחיל כהעתק של תבנית. שינוי בתבנית לא משנה אירועים שכבר נוצרו ממנה.',
    backToSpace: 'הקבוצה',
    commonTitle: 'תבניות בסיס',
    commonAbout:
      'נקודות התחלה לאירועים חדשים. כל קבוצה מעתיקה את מה שהיא צריכה, ושינוי כאן לא משנה את ההעתקים. רק מנהלי המערכת רואים את הדף הזה.',
    none: 'אין עדיין תבניות. הוסיפו כאן למטה את הראשונה.',
    hidden: 'בארכיון',
    summary: (type: EventType, price: Price) => `${eventTypes[type].name} · ${priceText(price)}`,
    edit: 'עריכה',
    editFor: (name: string) => `עריכה: ${isolated(name)}`,
    newOfType: 'תבנית חדשה מסוג',
    start: 'המשך',
    addCopy: 'הוספת תבנית על בסיס',
    copy: 'הוספה',
    commonGroup: 'תבניות בסיס',
    ownGroup: 'התבניות של הקבוצה',

    newTitle: 'תבנית חדשה',
    typeLine: (type: EventType) => `${eventTypes[type].name}. ${eventTypes[type].about}`,
    name: 'שם התבנית (רק המארגנים רואים אותו)',
    reset: 'חזרה להגדרות המקור',
    resetAbout: 'הגדרות המקור הן ההגדרות שהיו לתבנית הזאת כשהועתקה.',
    hide: 'העברה לארכיון',
    showAgain: 'החזרה מהארכיון',
    close: 'סגירה',
    visibilityChanged: (name: string, isHidden: boolean) =>
      isHidden ? `התבנית ${isolated(name)} עברה לארכיון.` : `התבנית ${isolated(name)} חזרה מהארכיון.`,
  },

  settings: {
    title: 'שם האירוע',
    location: 'מקום (לא חובה)',
    about: 'פרטים (לא חובה)',
    aboutHint: 'מה שכדאי לדעת, למשל איפה חונים ומה להביא.',
    price: 'מחיר',
    priceKinds,
    amount: 'סכום (₪)',
    adult: 'מבוגר (₪)',
    child: 'ילד (₪)',
  },

  // What to tell people for each error code the API answers with.
  errors: {
    'invalid-name': `הזינו שם, עד ${MAX_NAME_LENGTH} תווים.`,
    'invalid-title': `הזינו שם לאירוע, עד ${MAX_NAME_LENGTH} תווים.`,
    'invalid-price': 'בדקו את המחיר. אם אין מה לשלם, בחרו ״חינם״.',
    'invalid-day': 'בחרו תאריך שעוד לא עבר.',
    'invalid-time': 'הזינו שעה, למשל 18:30.',
    'invalid-register-by': 'בחרו תאריך שאינו אחרי האירוע.',
    'invalid-status': 'מישהו אחר שינה את האירוע הזה עכשיו. רעננו את הדף.',
    'event-over': 'האירוע סוכם או בוטל. כדי לשנות אותו, פתחו אותו מחדש.',
    'not-found': 'הדף לא קיים, או שאין לכם גישה אליו.',
    forbidden: 'אין לכם הרשאה לעשות את זה. רעננו את הדף.',
    'no-access': 'כבר אין לכם גישה לאירועים. בקשו ממנהלי המערכת להוסיף אתכם.',
  } as Record<string, string>,
};
