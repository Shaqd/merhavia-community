// No imports: apps/hub/scripts/create-admin.ts runs this file directly under Node.

/**
 * ISO 8601 UTC with whole seconds, e.g. 2026-12-21T13:40:26Z: the same shape as the tables'
 * strftime defaults, so stored timestamps compare correctly as text.
 */
export function isoSeconds(date: Date): string {
  return `${date.toISOString().slice(0, 19)}Z`;
}
