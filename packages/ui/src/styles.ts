// Tailwind classes for the pieces every app's pages use. Pages add only layout to them: margins, widths
// and grids. The colours behind the names are in theme.css.

/** A page's title. */
export const TITLE = 'text-xl font-semibold';
/** The title of a form, or of one part of a page. */
export const HEADING = 'text-base font-semibold';

export const PRIMARY = 'rounded bg-ember px-4 py-2 font-medium text-white disabled:opacity-60';
export const SECONDARY = 'rounded border border-line px-4 py-2 text-sm disabled:opacity-60';
/** A link in the text, or a button that looks like one. */
export const LINK = 'underline disabled:opacity-60';
export const INPUT = 'rounded border border-line px-3 py-2 text-base font-normal disabled:opacity-60';

/** A box for a list, a form or a table. */
export const PANEL = 'rounded-lg border border-line bg-panel';
/** A box for something that was just made. */
export const SUCCESS_PANEL = 'rounded-lg border border-green-300 bg-green-50';
/** A page's one narrow box, in the middle of the screen. */
export const CARD = `mx-auto mt-6 max-w-sm ${PANEL} p-5`;
