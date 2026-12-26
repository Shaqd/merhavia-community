// Tailwind classes for the pieces every app's pages use. Pages add only layout to them: margins, widths
// and grids. The colours behind the names are in theme.css.
//
// Text is 16 pixels unless it says otherwise: HINT for what is less important, and only badges are smaller.

/** A page's title. Page writes it, so pages rarely need this. */
export const TITLE = 'text-xl font-semibold';
/** The title of a form, or of one part of a page. */
export const HEADING = 'text-base font-semibold';
/** An explanation, or a detail that matters less than what is beside it. */
export const HINT = 'text-sm text-soft';

// Everything that is pressed is at least 44 pixels high (min-h-11), and shows when it is under the pointer
// and when it is pressed. The keyboard's ring is in theme.css.
const BUTTON = 'inline-flex min-h-11 items-center justify-center rounded text-center disabled:opacity-60';
const PRESSABLE = 'not-disabled:hover:bg-faint not-disabled:active:bg-line';

/** The one main thing to do in a form or on a page. */
export const PRIMARY = `${BUTTON} bg-ember px-4 py-2 font-medium text-on-ember not-disabled:hover:brightness-90 not-disabled:active:brightness-75`;
export const SECONDARY = `${BUTTON} border border-field bg-panel px-4 py-2 ${PRESSABLE}`;
/** For actions in the rows of a list, and side actions under a form. */
export const SMALL_BUTTON = `${BUTTON} border border-line bg-panel px-3 py-1 text-sm ${PRESSABLE}`;
/** A link inside a sentence. */
export const LINK = 'underline underline-offset-2 hover:decoration-2';
export const INPUT =
  'min-h-11 min-w-0 rounded border border-field bg-panel px-3 py-2 text-base font-normal placeholder:text-soft disabled:opacity-60 aria-invalid:border-danger';

/** A box for a list, a form or a table. */
export const PANEL = 'rounded-lg border border-line bg-panel';
/** A box that is one big link. */
export const PANEL_LINK = `${PANEL} flex min-h-11 items-center justify-between gap-3 p-4 ${PRESSABLE}`;
/** A box for something that was just made. */
export const SUCCESS_PANEL = 'rounded-lg border border-success bg-success-pale';
