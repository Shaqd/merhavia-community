import type { ReactNode } from 'react';

const TONES = {
  strong: 'bg-ink text-panel',
  quiet: 'bg-faint text-soft',
  good: 'bg-green-100 text-green-800',
  waiting: 'bg-amber-100 text-amber-800',
};

/** A short label for the state something is in, such as "space admin" or "hidden". */
export function Badge({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  return <span className={`rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap ${TONES[tone]}`}>{children}</span>;
}
