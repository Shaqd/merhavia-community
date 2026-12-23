import { MAX_NAME_LENGTH } from '@merhavia/auth';
import { ErrorText, Field, INPUT, PANEL, PRIMARY, SECONDARY, type Result } from '@merhavia/ui';
import { useState, type FormEvent } from 'react';
import { EVENT_TYPES, type EventType, type Settings } from '../shared/settings';
import { api, errorMessage, type Template } from './api';
import { fromDraft, SettingsFields, toDraft } from './SettingsFields';

const NEW: Settings = { title: '', location: '', price: { kind: 'free' }, extras: {} };

type Props = {
  /** Null for a new common template, which is saved only when the form is. */
  template: Template | null;
  type: EventType;
  onSaved: (template: Template) => void;
  onClose: () => void;
};

export function TemplateForm({ template, type, onSaved, onClose }: Props) {
  const [name, setName] = useState(template?.name ?? '');
  const [draft, setDraft] = useState(() => toDraft(template?.settings ?? NEW));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const defaults = template?.defaults;

  async function send(request: Promise<Result<{ template: Template }>>) {
    setBusy(true);
    setError(null);
    const result = await request;
    setBusy(false);
    if (result.ok) onSaved(result.data.template);
    else setError(errorMessage(result));
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const settings = fromDraft(draft);
    return send(template ? api.updateTemplate(template.id, { name, settings }) : api.createTemplate(type, name, settings));
  }

  return (
    <form onSubmit={save} className={`${PANEL} mt-4 flex flex-col gap-4 p-4`}>
      <div>
        <h3 className="font-semibold">{template ? <bdi>{template.name}</bdi> : 'New template'}</h3>
        <p className="mt-0.5 text-sm text-stone-600">
          {EVENT_TYPES[type].name}. {EVENT_TYPES[type].about}
        </p>
      </div>
      <Field label="Template name">
        <input required dir="auto" maxLength={MAX_NAME_LENGTH} value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />
      </Field>
      <SettingsFields type={type} draft={draft} onChange={setDraft} />
      <ErrorText text={error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={PRIMARY}>
          {busy ? 'Saving…' : 'Save'}
        </button>
        {defaults && (
          // Only fills in the form, so it can still be checked, changed or dropped before saving.
          <button type="button" disabled={busy} onClick={() => setDraft(toDraft(defaults))} className={SECONDARY}>
            Reset to defaults
          </button>
        )}
        {template && (
          <button
            type="button"
            disabled={busy}
            onClick={() => send(api.updateTemplate(template.id, { hidden: !template.hidden }))}
            className={SECONDARY}
          >
            {template.hidden ? 'Show again' : 'Hide'}
          </button>
        )}
        <button type="button" onClick={onClose} className={`${SECONDARY} ms-auto`}>
          Close
        </button>
      </div>
      {defaults && (
        <p className="text-xs text-stone-500">The defaults are the settings this template had when it was copied.</p>
      )}
    </form>
  );
}
