import { cloneElement, useId, type ReactElement } from 'react';
import { ErrorText } from './messages';
import { HINT, SMALL_BUTTON } from './styles';
import { commonTexts } from './texts';

const LABEL = 'text-sm font-medium';

type ControlProps = { id?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean };

type FieldProps = {
  label: string;
  /** Help that stays under the field. */
  hint?: string;
  /** What is wrong with what was typed. */
  error?: string | null;
  /** The input or select itself. */
  children: ReactElement<ControlProps>;
};

/** A form field with its label, hint and error, tied together for screen readers. */
export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      {cloneElement(children, { id, 'aria-describedby': describedBy || undefined, 'aria-invalid': error ? true : undefined })}
      {hint && (
        <p id={`${id}-hint`} className={HINT}>
          {hint}
        </p>
      )}
      {error && (
        <div id={`${id}-error`}>
          <ErrorText text={error} />
        </div>
      )}
    </div>
  );
}

type CheckboxProps = {
  label: string;
  /** Why it can't be changed, for example. */
  note?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
};

/** A setting that is on or off. */
export function Checkbox({ label, note, checked, disabled, onChange }: CheckboxProps) {
  return (
    <label className="flex min-h-11 items-center gap-2 font-medium">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
      {note && <span className={`${HINT} font-normal`}>{note}</span>}
    </label>
  );
}

type NumberFieldProps = { label: string; value: number; min?: number; max: number; onChange: (value: number) => void };

/** A small whole number, set with a minus and a plus: how many adults, or how many grills. */
export function NumberField({ label, value, min = 0, max, onChange }: NumberFieldProps) {
  const id = useId();
  const step = (by: number, name: string, sign: string) => (
    <button
      type="button"
      aria-label={name}
      disabled={value + by < min || value + by > max}
      onClick={() => onChange(value + by)}
      className={`${SMALL_BUTTON} min-w-11 text-lg`}
    >
      {sign}
    </button>
  );
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-1">
      <span id={id} className={LABEL}>
        {label}
      </span>
      <div className="flex items-center gap-2">
        {step(-1, commonTexts.oneLess, '−')}
        <output className="min-w-10 text-center text-lg tabular-nums">{value}</output>
        {step(1, commonTexts.oneMore, '+')}
      </div>
    </div>
  );
}
