import { useEffect, useId, useRef } from 'react';
import { HEADING, PRIMARY, SECONDARY } from './styles';

type ConfirmProps = {
  question: string;
  /** What will happen, and that it can't be taken back. */
  detail: string;
  /** Both buttons say what they do: "Cancel the event" and "Keep it", not "Yes" and "No". */
  confirm: string;
  keep: string;
  onConfirm: () => void;
  onKeep: () => void;
};

/**
 * Asks before one of the few actions that can't be taken back (docs/DESIGN.md §4). It is on screen while it is
 * rendered. Everyday actions don't ask: they are done at once, and DoneMessage offers to undo them.
 */
export function Confirm({ question, detail, confirm, keep, onConfirm, onKeep }: ConfirmProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const shown = dialog.current;
    shown?.showModal();
    return () => shown?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      // The Escape key closes it by itself. React's development mode closes and reopens it, which isn't an answer.
      onClose={() => !dialog.current?.open && onKeep()}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg border border-line bg-panel p-5 text-ink shadow-lg backdrop:bg-ink/50"
    >
      <h2 id={id} className={HEADING}>
        {question}
      </h2>
      <p className="mt-2">{detail}</p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onKeep} className={SECONDARY}>
          {keep}
        </button>
        <button type="button" onClick={onConfirm} className={PRIMARY}>
          {confirm}
        </button>
      </div>
    </dialog>
  );
}
