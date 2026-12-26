import { israelDay } from '@merhavia/auth';
import {
  commonTexts,
  Empty,
  ErrorText,
  Field,
  formErrors,
  HINT,
  INPUT,
  LoadStatus,
  navigate,
  Page,
  PageLink,
  PANEL,
  PRIMARY,
  SECONDARY,
  useLoaded,
  type Failure,
  type Result,
} from '@merhavia/ui';
import { isolated } from '@merhavia/ui/format';
import { useState, type FormEvent, type ReactNode } from 'react';
import type { EventDates, EventSource, SpaceEvent } from '../shared/events';
import type { EventType, Settings } from '../shared/settings';
import { texts } from '../shared/texts';
import { api, errorMessage, type NewEventChoices, type Template } from './api';
import { eventPath, HOME, spacePath } from './paths';
import { fromDraft, SettingsFields, toDraft, type Draft } from './SettingsFields';

// The form for a new event, and for changing one.

/** The form as it is being filled in. */
type Form = { dates: EventDates; draft: Draft };

/** What a new event can start from: it brings the event's type and fills in its settings. */
type Start = { key: string; label: string; from: EventSource; type: EventType; settings: Settings };

function lastEventStart({ id, type, settings, day }: SpaceEvent): Start {
  return { key: `event-${id}`, label: texts.eventForm.lastEvent(settings.title, day), from: { event: id }, type, settings };
}

function templateStart({ id, name, type, settings }: Template): Start {
  return { key: `template-${id}`, label: name, from: { template: id }, type, settings };
}

export function NewEvent({ spaceId }: { spaceId: number }) {
  const loaded = useLoaded(() => api.newEventChoices(spaceId));
  const space = loaded.data?.space;
  return (
    <Page
      title={texts.eventForm.newTitle}
      back={{ to: spacePath(spaceId), label: space ? isolated(space.name) : texts.templates.backToSpace }}
    >
      <LoadStatus loaded={loaded} message={errorMessage} />
      {loaded.data && <NewEventForm spaceId={spaceId} choices={loaded.data} />}
    </Page>
  );
}

function NewEventForm({ spaceId, choices }: { spaceId: number; choices: NewEventChoices }) {
  const last = choices.lastEvent && lastEventStart(choices.lastEvent);
  const own = choices.templates.map(templateStart);
  const common = choices.common.map(templateStart);
  const starts = [...(last ? [last] : []), ...own, ...common];
  if (starts[0] === undefined) return <Empty text={texts.eventForm.noStart} />;
  return <StartedForm spaceId={spaceId} first={starts[0]} last={last} own={own} common={common} />;
}

type StartedFormProps = { spaceId: number; first: Start; last: Start | null; own: Start[]; common: Start[] };

function StartedForm({ spaceId, first, last, own, common }: StartedFormProps) {
  const [start, setStart] = useState(first);
  const [form, setForm] = useState<Form>(() => ({
    dates: { day: '', time: null, registerBy: null },
    draft: toDraft(first.type, first.settings),
  }));

  /** Fills in the settings of what was picked. The dates stay. */
  function pick(key: string) {
    const picked = [last, ...own, ...common].find((s) => s?.key === key);
    if (!picked) return;
    setStart(picked);
    setForm({ ...form, draft: toDraft(picked.type, picked.settings) });
  }

  return (
    <EventForm
      type={start.type}
      form={form}
      onChange={setForm}
      firstDay={israelDay(new Date())}
      submit={{ label: texts.eventForm.create, busy: texts.eventForm.creating, hint: texts.eventForm.createHint }}
      send={(dates, settings) => api.createEvent(spaceId, start.from, dates, settings)}
      cancelTo={spacePath(spaceId)}
    >
      <Field label={texts.eventForm.startFrom} hint={texts.eventForm.startHint}>
        <select value={start.key} onChange={(e) => pick(e.target.value)} className={INPUT}>
          {last && startOption(last)}
          {own.length > 0 && <optgroup label={texts.templates.ownGroup}>{own.map(startOption)}</optgroup>}
          {common.length > 0 && <optgroup label={texts.templates.commonGroup}>{common.map(startOption)}</optgroup>}
        </select>
      </Field>
    </EventForm>
  );
}

const startOption = ({ key, label }: Start) => (
  <option key={key} value={key}>
    {label}
  </option>
);

export function EditEvent({ id }: { id: number }) {
  const loaded = useLoaded(() => api.event(id));
  const event = loaded.data?.event;
  const canEdit = event?.canManage && (event.status === 'draft' || event.status === 'open');
  return (
    <Page
      title={texts.eventForm.editTitle}
      back={event ? { to: eventPath(id), label: isolated(event.settings.title) } : { to: HOME, label: commonTexts.apps.events }}
    >
      <LoadStatus loaded={loaded} message={errorMessage} />
      {event && (canEdit ? <EditEventForm event={event} /> : <Empty text={texts.eventForm.cantEdit} />)}
    </Page>
  );
}

function EditEventForm({ event }: { event: SpaceEvent }) {
  const { day, time, registerBy } = event;
  const [form, setForm] = useState<Form>(() => ({
    dates: { day, time, registerBy },
    draft: toDraft(event.type, event.settings),
  }));
  return (
    <EventForm
      type={event.type}
      form={form}
      onChange={setForm}
      submit={{ label: texts.form.save, busy: texts.form.saving }}
      priceHint={event.status === 'open' ? texts.eventForm.priceHint : undefined}
      send={(dates, settings) => api.updateEvent(event.id, dates, settings)}
      cancelTo={eventPath(event.id)}
    />
  );
}

const FIELDS = {
  'invalid-day': 'day',
  'invalid-time': 'time',
  'invalid-register-by': 'registerBy',
  'invalid-title': 'title',
  'invalid-price': 'price',
} as const;

type EventFormProps = {
  type: EventType;
  form: Form;
  onChange: (form: Form) => void;
  /** The first day that can be picked. */
  firstDay?: string;
  priceHint?: string;
  submit: { label: string; busy: string; hint?: string };
  send: (dates: EventDates, settings: Settings) => Promise<Result<{ event: SpaceEvent }>>;
  cancelTo: string;
  /** Fields that come before the others. */
  children?: ReactNode;
};

function EventForm({ type, form, onChange, firstDay, priceHint, submit, send, cancelTo, children }: EventFormProps) {
  const { dates, draft } = form;
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const errors = formErrors(failure, FIELDS, errorMessage);
  const set = (changes: Partial<EventDates>) => onChange({ ...form, dates: { ...dates, ...changes } });

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailure(null);
    const result = await send(dates, fromDraft(draft));
    // Replaced, so that Back from the event doesn't open a form that was already saved.
    if (result.ok) return navigate(eventPath(result.data.event.id), { replace: true });
    setBusy(false);
    setFailure(result);
  }

  return (
    <form onSubmit={save} className={`${PANEL} flex flex-col gap-4 p-4`}>
      {children}
      <p className={HINT}>{texts.templates.typeLine(type)}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={texts.eventForm.day} error={errors.on('day')}>
          <input
            type="date"
            required
            min={firstDay}
            value={dates.day}
            onChange={(e) => set({ day: e.target.value })}
            className={INPUT}
          />
        </Field>
        <Field label={texts.eventForm.time} error={errors.on('time')}>
          <input type="time" value={dates.time ?? ''} onChange={(e) => set({ time: e.target.value || null })} className={INPUT} />
        </Field>
        <div className="sm:col-span-2">
          <Field label={texts.eventForm.registerBy} hint={texts.eventForm.registerByHint} error={errors.on('registerBy')}>
            <input
              type="date"
              max={dates.day || undefined}
              value={dates.registerBy ?? ''}
              onChange={(e) => set({ registerBy: e.target.value || null })}
              className={INPUT}
            />
          </Field>
        </div>
      </div>
      <SettingsFields
        type={type}
        draft={draft}
        onChange={(changed) => onChange({ ...form, draft: changed })}
        titleError={errors.on('title')}
        priceError={errors.on('price')}
        priceHint={priceHint}
      />
      <ErrorText text={errors.rest} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={PRIMARY}>
          {busy ? submit.busy : submit.label}
        </button>
        <PageLink to={cancelTo} className={SECONDARY}>
          {texts.form.cancel}
        </PageLink>
      </div>
      {submit.hint && <p className={HINT}>{submit.hint}</p>}
    </form>
  );
}
