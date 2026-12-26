import type { ReactNode } from 'react';

const TONES = {
  strong: 'bg-ink text-panel',
  quiet: 'bg-faint text-soft',
  good: 'bg-success-pale text-success',
  waiting: 'bg-waiting-pale text-waiting',
};

/** A short label for the state something is in, such as "space admin" or "hidden". */
export function Badge({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  return <span className={`rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap ${TONES[tone]}`}>{children}</span>;
}
