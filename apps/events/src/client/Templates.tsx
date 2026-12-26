import {
  Badge,
  commonTexts,
  DoneMessage,
  Empty,
  ErrorText,
  Field,
  HINT,
  INPUT,
  LoadStatus,
  Page,
  PANEL,
  SECONDARY,
  SMALL_BUTTON,
  useLoaded,
  type Done,
} from '@merhavia/ui';
import { isolated } from '@merhavia/ui/format';
import { useState, type FormEvent, type ReactNode } from 'react';
import { EVENT_TYPES, type EventType } from '../shared/settings';
import { texts } from '../shared/texts';
import { api, errorMessage, type Template } from './api';
import { HOME, spacePath } from './paths';
import { TemplateForm } from './TemplateForm';

// The templates that events start from (docs/DESIGN.md §6): the common ones, which system admins edit,
// and each space's own copies, which the space's admins edit.

/** What the form is open on, if it is: a template, or null for a new common one of this type. */
type Open = { type: EventType; template: Template | null } | null;

/** A change to the list as it is when the change is made, which an undo may do long after it was offered. */
type Change = (templates: Template[]) => Template[];

export function CommonTemplates() {
  const loaded = useLoaded(api.commonTemplates);
  const [open, setOpen] = useState<Open>(null);
  const templates = loaded.data?.templates;

  return (
    <Page title={texts.templates.commonTitle} back={{ to: HOME, label: commonTexts.apps.events }}>
      <p className={HINT}>{texts.templates.commonAbout}</p>
      <LoadStatus loaded={loaded} message={errorMessage} />
      {templates && (
        <>
          <TemplateList
            templates={templates}
            open={open}
            onOpen={setOpen}
            onChange={(change) => loaded.setData((data) => data && { templates: change(data.templates) })}
          />
          <Picker
            label={texts.templates.newOfType}
            button={texts.templates.start}
            onPick={async (type) => setOpen({ type: type as EventType, template: null })}
          >
            {(Object.keys(EVENT_TYPES) as EventType[]).map((type) => (
              <option key={type} value={type}>
                {texts.eventTypes[type].name}
              </option>
            ))}
          </Picker>
        </>
      )}
    </Page>
  );
}

export function SpaceTemplates({ spaceId }: { spaceId: number }) {
  const loaded = useLoaded(() => api.spaceTemplates(spaceId));
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const space = loaded.data?.space;

  function change(update: Change) {
    loaded.setData((data) => data && { ...data, templates: update(data.templates) });
  }

  async function copy(from: string) {
    setError(null);
    const result = await api.copyTemplate(spaceId, Number(from));
    if (!result.ok) return setError(errorMessage(result));
    const { template } = result.data;
    change((list) => [...list, template]);
    setOpen({ type: template.type, template });
  }

  const own = (loaded.data?.templates ?? []).filter((t) => !t.hidden);
  return (
    <Page
      title={texts.templates.title}
      back={{ to: spacePath(spaceId), label: space ? isolated(space.name) : texts.templates.backToSpace }}
    >
      <p className={HINT}>{texts.templates.about}</p>
      <LoadStatus loaded={loaded} message={errorMessage} />
      {loaded.data && (
        <>
          <TemplateList templates={loaded.data.templates} open={open} onOpen={setOpen} onChange={change} />
          <ErrorText text={error} />
          <Picker label={texts.templates.addCopy} button={texts.templates.copy} onPick={copy}>
            <optgroup label={texts.templates.commonGroup}>{loaded.data.common.map(templateOption)}</optgroup>
            {own.length > 0 && <optgroup label={texts.templates.ownGroup}>{own.map(templateOption)}</optgroup>}
          </Picker>
        </>
      )}
    </Page>
  );
}

const templateOption = ({ id, name }: Template) => (
  <option key={id} value={id}>
    {name}
  </option>
);

type TemplateListProps = {
  templates: Template[];
  open: Open;
  onOpen: (open: Open) => void;
  onChange: (change: Change) => void;
};

/** The form, when it is open, above the templates; hidden ones come last. */
function TemplateList({ templates, open, onOpen, onChange }: TemplateListProps) {
  const [done, setDone] = useState<Done | null>(null);
  const [error, setError] = useState<string | null>(null);

  function put(template: Template) {
    onChange((list) =>
      list.some((t) => t.id === template.id) ? list.map((t) => (t.id === template.id ? template : t)) : [...list, template],
    );
  }

  function saved(template: Template) {
    put(template);
    onOpen(null);
  }

  function showDone(template: Template, undo?: () => void) {
    setDone({ text: texts.templates.visibilityChanged(template.name, template.hidden), undo });
  }

  function visibilityChanged(template: Template) {
    setError(null);
    saved(template);
    showDone(template, () => undoVisibility(template));
  }

  async function undoVisibility(template: Template) {
    setError(null);
    const result = await api.updateTemplate(template.id, { hidden: !template.hidden });
    if (!result.ok) return setError(errorMessage(result));
    put(result.data.template);
    showDone(result.data.template);
  }

  const shown = [...templates.filter((t) => !t.hidden), ...templates.filter((t) => t.hidden)];
  return (
    <>
      {open && (
        <TemplateForm
          // Keyed, so opening another template starts the form afresh.
          key={open.template?.id ?? open.type}
          type={open.type}
          // The one in the list, which an undo may have changed since the form opened.
          template={templates.find((t) => t.id === open.template?.id) ?? open.template}
          onSaved={saved}
          onVisibilityChanged={visibilityChanged}
          onClose={() => onOpen(null)}
        />
      )}
      <ErrorText text={error} />
      {shown.length === 0 ? (
        <Empty text={texts.templates.none} />
      ) : (
        <ul className={PANEL}>
          {shown.map((template) => (
            <li
              key={template.id}
              className={`flex items-center gap-3 border-b border-faint px-4 py-3 last:border-0 ${template.hidden ? 'text-soft' : ''}`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <bdi className="font-medium">{template.name}</bdi>
                  {template.hidden && <Badge tone="quiet">{texts.templates.hidden}</Badge>}
                </div>
                <p className={HINT}>{texts.templates.summary(template.type, template.settings.price)}</p>
              </div>
              <button
                type="button"
                onClick={() => onOpen({ type: template.type, template })}
                aria-label={texts.templates.editFor(template.name)}
                className={`${SMALL_BUTTON} ms-auto`}
              >
                {texts.templates.edit}
              </button>
            </li>
          ))}
        </ul>
      )}
      <DoneMessage done={done} onClose={() => setDone(null)} />
    </>
  );
}

type PickerProps = { label: string; button: string; onPick: (value: string) => Promise<void>; children: ReactNode };

/** A list to pick from, with its options as children, and a button that acts on the choice. */
function Picker({ label, button, onPick, children }: PickerProps) {
  const [busy, setBusy] = useState(false);

  async function pick(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const picked = new FormData(event.currentTarget).get('picked');
    setBusy(true);
    await onPick(String(picked));
    setBusy(false);
  }

  return (
    <form onSubmit={pick} className={`${PANEL} flex flex-wrap items-end gap-2 p-4`}>
      <div className="min-w-0">
        <Field label={label}>
          <select name="picked" required className={`${INPUT} max-w-full`}>
            {children}
          </select>
        </Field>
      </div>
      <button type="submit" disabled={busy} className={SECONDARY}>
        {button}
      </button>
    </form>
  );
}
