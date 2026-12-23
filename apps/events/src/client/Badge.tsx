import type { ReactNode } from 'react';

/** A short label after a name, such as "space admin". */
export function Badge({ style, children }: { style: string; children: ReactNode }) {
  return <span className={`ms-2 rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap ${style}`}>{children}</span>;
}
