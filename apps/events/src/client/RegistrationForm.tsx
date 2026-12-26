import { ErrorText, NumberField, PRIMARY, SECONDARY } from '@merhavia/ui';
import { useState, type FormEvent } from 'react';
import { amountOwed, MAX_PEOPLE, type Household, type Price } from '../shared/settings';
import { texts } from '../shared/texts';

/** Registers a person (`to` is how many are coming), or cancels (`to` is null). Answers with what went wrong, if anything. */
export type ChangeRegistration = (person: { id: number; displayName: string }, from: Household | null, to: Household | null) => Promise<string | null>;

type Props = {
  /** What they pay by: the event's price, or the one they first registered at. */
  price: Price;
  /** The numbers to start from: their own, if they registered before. */
  household: Household | null;
  submitLabel: string;
  save: (household: Household) => Promise<string | null>;
  /** After it was saved, or when they leave it as it was. */
  onClose?: () => void;
};

/** How many adults and children are coming, with the total before it is saved. */
export function RegistrationForm({ price, household, submitLabel, save, onClose }: Props) {
  const [adults, setAdults] = useState(household?.adults ?? 1);
  const [children, setChildren] = useState(household?.children ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const failed = await save({ adults, children });
    setBusy(false);
    if (failed === null) onClose?.();
    else setError(failed);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        <NumberField label={texts.registration.adults} min={1} max={MAX_PEOPLE} value={adults} onChange={setAdults} />
        <NumberField label={texts.registration.children} max={MAX_PEOPLE} value={children} onChange={setChildren} />
      </div>
      {price.kind !== 'free' && <p className="font-medium">{texts.registration.total(amountOwed(price, { adults, children }))}</p>}
      <ErrorText text={error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={PRIMARY}>
          {busy ? texts.form.saving : submitLabel}
        </button>
        {onClose && (
          <button type="button" disabled={busy} onClick={onClose} className={SECONDARY}>
            {texts.form.cancel}
          </button>
        )}
      </div>
    </form>
  );
}
