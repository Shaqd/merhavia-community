import { MAX_NAME_LENGTH, type Role } from '@merhavia/auth';
import { counted, isolated, moment } from '@merhavia/ui/format';
import { commonTexts } from '@merhavia/ui/texts';

// Every text the hub shows or sends, in Hebrew. docs/DESIGN.md §4 has the words to use. The texts every app shares
// are in packages/ui/src/texts.ts. The Worker uses this file too, so it imports nothing from the pages.

const COMMUNITY = commonTexts.community;

// What people are in an app. Only Events has roles so far.
const roles: Record<Role, string> = { member: 'חבר/ה', admin: 'מארגן/ת של כל הקבוצות' };

function codeFooter(minutes: number): string {
  const time = counted(minutes, { one: 'לדקה אחת', two: 'לשתי דקות', other: `ל־${minutes} דקות` });
  return `הקוד תקף ${time}. לא ביקשתם קוד? אפשר להתעלם מהמייל הזה.`;
}

export const texts = {
  signIn: {
    title: 'כניסה',
    continueTo: (app: string) => `כדי להמשיך ל${app}`,
    takingYou: (app: string) => `עוברים ל${app}…`,
    phone: 'מספר טלפון',
    submit: 'כניסה',
    differentNumber: 'כניסה עם מספר אחר',
  },

  // The 6-digit code sent by email, when signing in and when accepting an invite.
  code: {
    label: 'קוד',
    send: 'שליחת קוד',
    sending: 'שולחים…',
    sentTo: (address: string) => `שלחנו קוד בן 6 ספרות אל ${isolated(address)}. לא מוצאים אותו? בדקו בתיקיית הספאם.`,
    checking: 'בודקים…',
    sendNew: 'שליחת קוד חדש',
    newSent: 'שלחנו קוד חדש.',
    wrong: (left: number) =>
      `הקוד שגוי. ${counted(left, { one: 'נשאר ניסיון אחד', two: 'נשארו שני ניסיונות', other: `נשארו ${left} ניסיונות` })}.`,
  },

  link: {
    checking: 'בודקים את הקישור…',
    invalidTitle: 'הקישור לא עובד',
    alreadyJoined: (app: string) => `כבר הצטרפתם? המשיכו ל${app}`,
    hi: (name: string) => `שלום, ${isolated(name)}`,
    signsIn: 'הקישור הזה מכניס אתכם לאתר במכשיר הזה. הוא עובד פעם אחת.',
    signIn: 'כניסה',
    signingIn: 'נכנסים…',
    welcome: (name: string) => `ברוכים הבאים, ${isolated(name)}`,
    enterEmail: 'הזינו כתובת מייל. נשלח אליה קוד כדי לאשר אותה, וגם קודי הכניסה הבאים יגיעו אליה.',
    email: 'כתובת מייל',
    checkEmail: 'בדקו את המייל',
    confirm: 'אישור',
    differentEmail: 'כתובת אחרת',
  },

  account: {
    title: 'החשבון שלי',
    systemAdmin: 'מנהל/ת מערכת',
    yourApps: 'האזורים שלכם',
    noApps: 'עדיין אין כאן כלום. מנהלי המערכת יכולים לתת לכם גישה.',
    admin: roles.admin,
    managePeople: 'ניהול אנשים',
  },

  notFound: {
    title: 'הדף לא נמצא',
    message: 'אין דף בכתובת הזאת.',
    goHome: 'לדף הבית',
  },

  people: {
    title: 'אנשים',
    back: 'החשבון שלי',
    adminsOnly: 'רק מנהלי המערכת יכולים לנהל אנשים.',
    add: 'הוספת אדם',
    columns: { name: 'שם', phone: 'טלפון', email: 'מייל', status: 'מצב', access: 'גישה' },
    status: { active: 'פעיל/ה', invited: 'טרם הצטרף/ה', disabled: 'חסום/ה' },
    systemAdmin: 'מנהל/ת מערכת',
    access: (app: string, role: Role) => `${app}: ${roles[role]}`,
    edit: 'עריכה',
    enabled: (name: string) => `החסימה של ${isolated(name)} בוטלה.`,
    disabled: (name: string) => `הכניסה של ${isolated(name)} נחסמה.`,
  },

  personForm: {
    addTitle: 'הוספת אדם',
    name: 'שם',
    phone: 'מספר טלפון',
    noAccess: 'אין גישה',
    member: roles.member,
    admin: roles.admin,
    systemAdmin: 'מנהל/ת מערכת: גישה מלאה לכל האתר',
    notForYourself: '(אי אפשר לשנות לעצמכם)',
    saving: 'שומרים…',
    addAndInvite: 'הוספה ויצירת קישור הזמנה',
    save: 'שמירה',
    newInviteLink: 'קישור הזמנה חדש',
    signInLink: 'קישור כניסה חד־פעמי',
    enable: 'ביטול החסימה',
    disable: 'חסימה',
    close: 'סגירה',
    signInLinkHint:
      'קישור כניסה חד־פעמי מיועד למקרה שהמייל לא עובד. כל מי שיש לו הקישור יכול להיכנס איתו בשם האדם הזה, פעם אחת ובתוך 24 שעות.',
  },

  linkBox: {
    invite: (name: string, expiresAt: string) =>
      `קישור הזמנה עבור ${isolated(name)}, בתוקף עד ${moment(expiresAt)}. הקישור אישי, אל תשלחו אותו לאנשים אחרים.`,
    signIn: (name: string, expiresAt: string) =>
      `קישור כניסה חד־פעמי עבור ${isolated(name)}, בתוקף עד ${moment(expiresAt)}. הקישור אישי, אל תשלחו אותו לאנשים אחרים.`,
    leadsTo: 'לאן הקישור מוביל (לא חובה)',
    leadsToHint: 'הדביקו כתובת של אירוע, והוא ייפתח מיד אחרי הכניסה.',
    leadsNowhere: 'זו לא כתובת של דף אירועים באתר הזה, ולכן הקישור לא יוביל לשם.',
    label: 'קישור',
    copy: 'העתקה',
    copied: 'הועתק',
    whatsapp: 'שליחה בוואטסאפ',
  },

  backup: {
    none: 'אין עדיין גיבוי. גיבוי נוצר בכל לילה.',
    stale: (takenAt: string) =>
      `הגיבוי האחרון הוא מ־${moment(takenAt)}, אף שגיבוי אמור להיווצר בכל לילה. בדקו את הלוגים של ${isolated('merhavia-hub')} (${isolated('docs/DEPLOY.md')}).`,
    last: (takenAt: string, kilobytes: number) => `הגיבוי האחרון: ${moment(takenAt)} · ${kilobytes} ק״ב`,
  },

  // What to tell people for each error code the API answers with.
  errors: {
    'invalid-phone': 'הזינו מספר נייד ישראלי: 05X ועוד 7 ספרות, למשל 050-123-4567.',
    'unknown-phone': 'המספר הזה לא רשום. בקשו הזמנה ממנהלי המערכת.',
    'not-active': 'החשבון הזה לא פעיל. אם קיבלתם הזמנה, פתחו את הקישור שבה.',
    'too-many-codes': 'נשלחו יותר מדי קודים למספר הזה. נסו שוב בעוד שעה.',
    'daily-limit': 'נשלחו היום יותר מדי קודים. נסו שוב מחר, או בקשו קישור כניסה ממנהלי המערכת.',
    'email-unavailable': 'אי אפשר לשלוח מיילים כרגע. בקשו קישור כניסה ממנהלי המערכת.',
    'invalid-code': 'הזינו את 6 הספרות שקיבלתם במייל.',
    'no-code': 'הקוד הזה כבר לא תקף. בקשו קוד חדש.',
    'too-many-attempts': 'יותר מדי ניסיונות שגויים. בקשו קוד חדש.',
    'invalid-email': 'זו לא כתובת מייל תקינה.',
    'link-invalid': 'תוקף הקישור פג, או שכבר השתמשו בו. בקשו קישור חדש ממנהלי המערכת.',
    'invalid-name': `הזינו שם, עד ${MAX_NAME_LENGTH} תווים.`,
    'invalid-role': 'אי אפשר לתת את הגישה הזאת.',
    'phone-taken': 'מספר הטלפון הזה כבר רשום אצל אדם אחר.',
    'not-yourself': 'אי אפשר לחסום את עצמכם, או להפסיק להיות מנהל/ת מערכת.',
    'not-found': 'האדם הזה כבר לא קיים. רעננו את הדף.',
    disabled: 'האדם הזה חסום. קודם בטלו את החסימה.',
    forbidden: 'רק מנהלי המערכת יכולים לעשות את זה.',
  } as Record<string, string>,

  // Emails have no isolating marks: the address and the code stand on their own.
  emails: {
    signInCode: (code: string, minutes: number) => ({
      subject: `קוד הכניסה שלכם: ${code}`,
      text: `קוד הכניסה שלכם ל${COMMUNITY} הוא ${code}.\n\n${codeFooter(minutes)}`,
    }),
    confirmEmailCode: (code: string, minutes: number) => ({
      subject: `הקוד לאישור כתובת המייל: ${code}`,
      text: `הקוד שלכם ל${COMMUNITY} הוא ${code}. הזינו אותו כדי לאשר את כתובת המייל הזאת. גם קודי הכניסה הבאים יגיעו לכאן.\n\n${codeFooter(minutes)}`,
    }),
  },

  // Each address is on a line of its own, so that it doesn't get mixed into the Hebrew.
  whatsapp: {
    invite: (name: string, url: string) => `שלום ${name}, זה הקישור להצטרפות ל${COMMUNITY}:\n${url}`,
    signIn: (name: string, expiresAt: string, url: string) =>
      `שלום ${name}, זה קישור לכניסה ל${COMMUNITY}. הוא עובד פעם אחת, עד ${moment(expiresAt)}:\n${url}`,
  },
};
