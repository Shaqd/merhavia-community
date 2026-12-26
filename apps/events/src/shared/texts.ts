import { MAX_NAME_LENGTH, type Role } from '@merhavia/auth';
import { counted, day, isolated, listed, money } from '@merhavia/ui/format';
import type { EventStatus, Registration, SpaceEvent } from './events';
import { MAX_PEOPLE, type EventType, type Extra, type Household, type Price } from './settings';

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

const when = (date: string, time: string | null) => (time === null ? day(date) : `${day(date)} בשעה ${time}`);

/** 2 מבוגרים, 3 ילדים */
function household({ adults, children }: Household): string {
  const texts = [counted(adults, { one: 'מבוגר אחד', other: `${adults} מבוגרים` })];
  if (children > 0) texts.push(counted(children, { one: 'ילד אחד', other: `${children} ילדים` }));
  return texts.join(', ');
}

/** What an event is, in a message about it: ״על האש חורף״, יום שישי, 15 בינואר 2027 בשעה 18:30 */
const eventInSentence = ({ settings, day: date, time }: SpaceEvent) => `״${isolated(settings.title)}״, ${when(date, time)}`;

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
    when,
    status: { draft: 'טיוטה', open: 'פתוח', closed: 'סוכם', cancelled: 'בוטל' } satisfies Record<EventStatus, string>,
    toClose: 'ממתין לסיכום',
    toRegister: 'להרשמה',
  },

  event: {
    when: 'מתי',
    noTime: 'השעה עוד לא נקבעה.',
    addToCalendar: 'הוספה ליומן',
    where: 'איפה',
    price: 'מחיר',
    registerBy: 'הרשמה עד',
    about: 'פרטים',
  },

  // A person's own registration for an event.
  registration: {
    title: 'ההרשמה שלכם',
    adults: 'מבוגרים',
    children: 'ילדים',
    household,
    total: (amount: number) => `סך הכול לתשלום: ${money(amount)}`,
    register: 'הרשמה',
    coming: (people: Household, isPast: boolean) => `${isPast ? 'נרשמתם' : 'אתם מגיעים'}: ${household(people)}`,
    owes: (amount: number) => `לתשלום: ${money(amount)}`,
    firstPrice: (price: string) => `לפי המחיר שהיה כשנרשמתם: ${price}.`,
    addedBy: (name: string) => `ההרשמה נעשתה על ידי ${isolated(name)}.`,
    change: 'שינוי מספר המגיעים',
    cancel: 'ביטול ההרשמה',
    until: (date: string) => `אפשר לשנות או לבטל עד סוף ${day(date)}.`,
    cancelled: 'ביטלתם את ההרשמה.',
    cancelledCanReturn: 'ביטלתם את ההרשמה. אפשר להירשם שוב.',
    closed: (organizers: string[]) =>
      `ההרשמה נסגרה. כדי להצטרף או לשנות, פנו ${organizers.length === 0 ? 'למארגנים' : `אל ${listed(organizers)}`}.`,
    eventCancelled: 'האירוע בוטל.',
    notAGuest: 'אתם לא ברשימת חברי הקבוצה. כדי להירשם, הוסיפו את עצמכם בדף הקבוצה.',
    /** What was just done. `name` is null for their own registration. */
    done: (name: string | null, from: Household | null, to: Household | null) => {
      if (to === null) return name === null ? 'ההרשמה בוטלה.' : `ההרשמה של ${isolated(name)} בוטלה.`;
      if (from === null) return name === null ? 'נרשמתם.' : `ההרשמה של ${isolated(name)} נשמרה.`;
      return name === null ? 'מספר המגיעים עודכן.' : `מספר המגיעים של ${isolated(name)} עודכן.`;
    },
  },

  // Who is coming to an event. Members see only the names and numbers.
  people: {
    title: (isPast: boolean) => (isPast ? 'מי נרשם' : 'מי מגיע'),
    nobody: 'עדיין אף אחד לא נרשם.',
    everyoneRegistered: 'כל חברי הקבוצה ענו.',
    nobodyCancelled: 'אף אחד לא ביטל.',
    lists: {
      coming: (count: number) => `נרשמו (${count})`,
      notRegistered: (count: number) => `לא נרשמו (${count})`,
      cancelled: (count: number) => `ביטלו (${count})`,
    },
    /** A registration in the organizers' list. Nobody owes anything for an event that was cancelled. */
    registered: ({ owed, addedBy, ...people }: Registration, isOwed: boolean) =>
      [
        household(people),
        isOwed && owed > 0 && money(owed),
        addedBy !== null && `נרשמו על ידי ${isolated(addedBy)}`,
      ]
        .filter(Boolean)
        .join(' · '),
    leftSpace: 'כבר לא בקבוצה',
    register: 'רישום',
    change: 'שינוי',
    cancel: 'ביטול הרשמה',
    remind: 'תזכורת בוואטסאפ',
    tell: 'הודעה בוואטסאפ',
  },

  // Messages an organizer sends. A web address is on a line of its own, so that it stays a link.
  whatsapp: {
    share: (event: SpaceEvent, url: string) =>
      [
        event.settings.title,
        when(event.day, event.time),
        ...(event.settings.location === '' ? [] : [event.settings.location]),
        '',
        event.registerBy === null ? 'פרטים והרשמה:' : `פרטים והרשמה, עד ${day(event.registerBy)}:`,
        url,
      ].join('\n'),
    remind: (name: string, event: SpaceEvent, url: string | null) =>
      [
        `שלום ${name}, עוד לא נרשמתם לאירוע ${eventInSentence(event)}.`,
        ...(url === null
          ? ['אתם מגיעים? כתבו לי כמה מבוגרים וכמה ילדים, ואני ארשום אתכם.']
          : [`אפשר להירשם כאן עד ${day(event.registerBy ?? event.day)}:`, url]),
      ].join('\n'),
    registered: (name: string, event: SpaceEvent, people: Household, url: string | null) =>
      [
        `שלום ${name}, רשמנו אתכם לאירוע ${eventInSentence(event)}: ${household(people)}.`,
        ...(url === null ? ['צריך לשנות משהו? כתבו לי.'] : ['לפרטים ולשינויים:', url]),
      ].join('\n'),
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
    share: 'שיתוף בוואטסאפ',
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
              : 'הוא יעבור לאירועים הקודמים, ורק מי שנרשמו יראו אותו, עם סימון שהוא בוטל. האתר לא מודיע להם, אז ספרו להם בעצמכם.',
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
    priceHint: 'מי שכבר נרשמו משלמים לפי המחיר שהיה כשנרשמו.',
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
    membersSee: 'מה חברי הקבוצה רואים',
    seeGuests: 'מי מגיע',
    seeMoney: 'הכסף: כמה שולם וכמה הוצא',
  },

  // What to tell people for each error code the API answers with.
  errors: {
    'invalid-name': `הזינו שם, עד ${MAX_NAME_LENGTH} תווים.`,
    'invalid-title': `הזינו שם לאירוע, עד ${MAX_NAME_LENGTH} תווים.`,
    'invalid-price': 'בדקו את המחיר. אם אין מה לשלם, בחרו ״חינם״.',
    'invalid-day': 'בחרו תאריך שעוד לא עבר.',
    'invalid-time': 'הזינו שעה, למשל 18:30.',
    'invalid-register-by': 'בחרו תאריך שאינו אחרי האירוע.',
    'invalid-people': `הזינו לפחות מבוגר אחד, ועד ${MAX_PEOPLE} מבוגרים ו־${MAX_PEOPLE} ילדים.`,
    'registration-closed': 'ההרשמה לאירוע הזה סגורה. רעננו את הדף.',
    'not-a-guest': 'אפשר לרשום רק את חברי הקבוצה. קודם הוסיפו את האדם הזה לקבוצה.',
    'invalid-status': 'מישהו אחר שינה את האירוע הזה עכשיו. רעננו את הדף.',
    'event-over': 'האירוע סוכם או בוטל. כדי לשנות אותו, פתחו אותו מחדש.',
    'not-found': 'הדף לא קיים, או שאין לכם גישה אליו.',
    forbidden: 'אין לכם הרשאה לעשות את זה. רעננו את הדף.',
    'no-access': 'כבר אין לכם גישה לאירועים. בקשו ממנהלי המערכת להוסיף אתכם.',
  } as Record<string, string>,
};
