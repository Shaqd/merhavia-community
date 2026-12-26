import { MAX_NAME_LENGTH } from '@merhavia/auth';
import { Checkbox, Field, INPUT, NumberField } from '@merhavia/ui';
import {
  EVENT_TYPES,
  MAX_ABOUT_LENGTH,
  MAX_AMOUNT,
  MAX_EXTRA,
  MAX_LOCATION_LENGTH,
  type EventType,
  type MembersSee,
  type Price,
  type Settings,
} from '../shared/settings';
import { texts } from '../shared/texts';

// The form fields for an event's settings.

/** Settings as they are being typed: amounts in shekels, and those of every kind of price kept. */
export type Draft = {
  title: string;
  location: string;
  about: string;
  price: Price['kind'];
  fixed: string;
  adult: string;
  child: string;
  extras: Record<string, number>;
  membersSee: MembersSee;
};

export function toDraft(type: EventType, { title, location, about, price, extras, membersSee }: Settings): Draft {
  return {
    title,
    location,
    about,
    price: price.kind,
    fixed: price.kind === 'fixed' ? shekels(price.amount) : '',
    adult: price.kind === 'per_person' ? shekels(price.adult) : '',
    child: price.kind === 'per_person' ? shekels(price.child) : '',
    // The server requires every extra of the type, so the draft always holds them all.
    extras: Object.fromEntries(EVENT_TYPES[type].extras.map((extra) => [extra, extras[extra] ?? 0])),
    membersSee,
  };
}

export function fromDraft({ title, location, about, price, fixed, adult, child, extras, membersSee }: Draft): Settings {
  const prices: Record<Price['kind'], Price> = {
    free: { kind: 'free' },
    fixed: { kind: 'fixed', amount: agorot(fixed) },
    per_person: { kind: 'per_person', adult: agorot(adult), child: agorot(child) },
  };
  return { title, location, about, price: prices[price], extras, membersSee };
}

const shekels = (amount: number) => String(amount / 100);
const agorot = (typed: string) => Math.round(Number(typed) * 100);

type Props = {
  type: EventType;
  draft: Draft;
  onChange: (draft: Draft) => void;
  titleError: string | null;
  priceError: string | null;
  priceHint?: string;
};

export function SettingsFields({ type, draft, onChange, titleError, priceError, priceHint }: Props) {
  const set = (changes: Partial<Draft>) => onChange({ ...draft, ...changes });
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={texts.settings.title} error={titleError}>
          <input
            required
            dir="auto"
            maxLength={MAX_NAME_LENGTH}
            value={draft.title}
            onChange={(e) => set({ title: e.target.value })}
            className={INPUT}
          />
        </Field>
        <Field label={texts.settings.location}>
          <input
            dir="auto"
            maxLength={MAX_LOCATION_LENGTH}
            value={draft.location}
            onChange={(e) => set({ location: e.target.value })}
            className={INPUT}
          />
        </Field>
      </div>
      <Field label={texts.settings.about} hint={texts.settings.aboutHint}>
        <textarea
          dir="auto"
          rows={4}
          maxLength={MAX_ABOUT_LENGTH}
          value={draft.about}
          onChange={(e) => set({ about: e.target.value })}
          className={INPUT}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <Field label={texts.settings.price} hint={priceHint} error={priceError}>
            <select value={draft.price} onChange={(e) => set({ price: e.target.value as Price['kind'] })} className={INPUT}>
              {Object.entries(texts.settings.priceKinds).map(([kind, label]) => (
                <option key={kind} value={kind}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {draft.price === 'fixed' && (
          <Amount label={texts.settings.amount} min={0.01} value={draft.fixed} onChange={(fixed) => set({ fixed })} />
        )}
        {draft.price === 'per_person' && (
          <>
            <Amount label={texts.settings.adult} min={0.01} value={draft.adult} onChange={(adult) => set({ adult })} />
            <Amount label={texts.settings.child} min={0} value={draft.child} onChange={(child) => set({ child })} />
          </>
        )}
      </div>
      {EVENT_TYPES[type].extras.map((extra) => (
        <NumberField
          key={extra}
          label={texts.extras[extra]}
          max={MAX_EXTRA}
          value={draft.extras[extra] ?? 0}
          onChange={(value) => set({ extras: { ...draft.extras, [extra]: value } })}
        />
      ))}
      <fieldset>
        <legend className="text-sm font-medium">{texts.settings.membersSee}</legend>
        <Checkbox
          label={texts.settings.seeGuests}
          checked={draft.membersSee.guests}
          onChange={(guests) => set({ membersSee: { ...draft.membersSee, guests } })}
        />
        <Checkbox
          label={texts.settings.seeMoney}
          checked={draft.membersSee.money}
          onChange={(money) => set({ membersSee: { ...draft.membersSee, money } })}
        />
      </fieldset>
    </>
  );
}

type AmountProps = { label: string; min: number; value: string; onChange: (value: string) => void };

function Amount({ label, min, value, onChange }: AmountProps) {
  return (
    <Field label={label}>
      <input
        type="number"
        inputMode="decimal"
        required
        min={min}
        max={MAX_AMOUNT / 100}
        step={0.01}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={INPUT}
      />
    </Field>
  );
}
