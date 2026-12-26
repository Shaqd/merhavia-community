import { MAX_NAME_LENGTH } from '@merhavia/auth';
import {
  ErrorText,
  Field,
  formErrors,
  HEADING,
  HINT,
  INPUT,
  PANEL,
  PRIMARY,
  SECONDARY,
  type Failure,
  type Result,
} from '@merhavia/ui';
import { useState, type FormEvent } from 'react';
import { DEFAULT_MEMBERS_SEE, type EventType, type Settings } from '../shared/settings';
import { texts } from '../shared/texts';
import { api, errorMessage, type Template } from './api';
import { fromDraft, SettingsFields, toDraft } from './SettingsFields';

const NEW: Settings = {
  title: '',
  location: '',
  about: '',
  price: { kind: 'free' },
  extras: {},
  membersSee: DEFAULT_MEMBERS_SEE,
};

const FIELDS = { 'invalid-name': 'name', 'invalid-title': 'title', 'invalid-price': 'price' } as const;

type Props = {
  /** Null for a new common template, which is saved only when the form is. */
  template: Template | null;
  type: EventType;
  onSaved: (template: Template) => void;
  /** After Hide or Show again. */
  onVisibilityChanged: (template: Template) => void;
  onClose: () => void;
};

export function TemplateForm({ template, type, onSaved, onVisibilityChanged, onClose }: Props) {
  const [name, setName] = useState(template?.name ?? '');
  const [draft, setDraft] = useState(() => toDraft(type, template?.settings ?? NEW));
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const errors = formErrors(failure, FIELDS, errorMessage);
  const defaults = template?.defaults;

  async function send(request: Promise<Result<{ template: Template }>>, onSuccess: (template: Template) => void) {
    setBusy(true);
    setFailure(null);
    const result = await request;
    setBusy(false);
    if (result.ok) onSuccess(result.data.template);
    else setFailure(result);
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const settings = fromDraft(draft);
    const request = template ? api.updateTemplate(template.id, { name, settings }) : api.createTemplate(type, name, settings);
    return send(request, onSaved);
  }

  return (
    <form onSubmit={save} className={`${PANEL} flex flex-col gap-4 p-4`}>
      <div>
        <h2 className={HEADING}>{template ? <bdi>{template.name}</bdi> : texts.templates.newTitle}</h2>
        <p className={HINT}>{texts.templates.typeLine(type)}</p>
      </div>
      <Field label={texts.templates.name} error={errors.on('name')}>
        <input required dir="auto" maxLength={MAX_NAME_LENGTH} value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />
      </Field>
      <SettingsFields
        type={type}
        draft={draft}
        onChange={setDraft}
        titleError={errors.on('title')}
        priceError={errors.on('price')}
      />
      <ErrorText text={errors.rest} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={PRIMARY}>
          {busy ? texts.form.saving : texts.form.save}
        </button>
        {defaults && (
          // Only fills in the form, so it can still be checked, changed or dropped before saving.
          <button type="button" disabled={busy} onClick={() => setDraft(toDraft(type, defaults))} className={SECONDARY}>
            {texts.templates.reset}
          </button>
        )}
        {template && (
          <button
            type="button"
            disabled={busy}
            onClick={() => send(api.updateTemplate(template.id, { hidden: !template.hidden }), onVisibilityChanged)}
            className={SECONDARY}
          >
            {template.hidden ? texts.templates.showAgain : texts.templates.hide}
          </button>
        )}
        <button type="button" onClick={onClose} className={`${SECONDARY} ms-auto`}>
          {texts.templates.close}
        </button>
      </div>
      {defaults && <p className={HINT}>{texts.templates.resetAbout}</p>}
    </form>
  );
}
