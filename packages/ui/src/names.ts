/** Sorts names the way a Hebrew reader expects. */
export const byHebrewName = new Intl.Collator('he').compare;
