import { useEffect, useEffectEvent, type ReactNode } from 'react';
import { HINT } from './styles';
import { commonTexts } from './texts';

// Short messages on a page. `className` is for the space around them, e.g. mt-4.

type MessageProps = { text: string | null; className?: string };

/** What went wrong, if anything did. */
export function ErrorText({ text, className = '' }: MessageProps) {
  return text ? (
    <p role="alert" className={`text-sm text-danger ${className}`}>
      {text}
    </p>
  ) : null;
}

/** What just worked, if there is something to say. */
export function SuccessText({ text, className = '' }: MessageProps) {
  return (
    <p role="status" className={text ? `text-sm text-success ${className}` : 'sr-only'}>
      {text}
    </p>
  );
}

export function Loading({ text = commonTexts.loading, className = '' }: { text?: string; className?: string }) {
  return <p className={`${HINT} ${className}`}>{text}</p>;
}

/** In place of a list with nothing in it: says so, and what to do next. */
export function Empty({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line p-4 text-soft">
      <p>{text}</p>
      {children}
    </div>
  );
}

export type Done = { text: string; undo?: () => void };

const DONE_SECONDS = 10;

/** Says that an everyday action was done, at the bottom of the screen for a few seconds, with a way to undo it. */
export function DoneMessage({ done, onClose }: { done: Done | null; onClose: () => void }) {
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (done === null) return;
    const timer = setTimeout(() => close(), DONE_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [done]);

  return (
    // Always on the page, as screen readers announce only what changes inside it.
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-4 z-10 flex justify-center">
      {done && (
        <div className="pointer-events-auto flex min-h-11 items-center gap-4 rounded-lg bg-ink px-4 py-1 text-panel shadow-lg [--ring:var(--color-panel)]">
          <span>{done.text}</span>
          {done.undo && (
            <button
              type="button"
              onClick={() => {
                onClose(); // first, so that undoing can show a message of its own
                done.undo?.();
              }}
              className="min-h-11 font-medium underline underline-offset-2 hover:decoration-2"
            >
              {commonTexts.undo}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
