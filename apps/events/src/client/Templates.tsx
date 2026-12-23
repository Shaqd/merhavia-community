import { ErrorText, Field, INPUT, PageLink, PANEL, SECONDARY } from '@merhavia/ui';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { EVENT_TYPES, type EventType } from '../shared/settings';
import { api, errorMessage, type Space, type Template } from './api';
import { Badge } from './Badge';
import { HOME, spacePath } from './paths';
import { priceText } from './price';
import { TemplateForm } from './TemplateForm';

// The templates that events start from (docs/DESIGN.md §6): the common ones, which the app admin edits,
// and each space's own copies, which the space's admins edit.

/** What the form is open on, if it is: a template, or null for a new common one of this type. */
type Open = { type: EventType; template: Template | null } | null;

export function CommonTemplates() {
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Open>(null);

  useEffect(() => {
    api.commonTemplates().then((result) => {
      if (result.ok) setTemplates(result.data.templates);
      else setError(errorMessage(result));
    });
  }, []);

  return (
    <section className="mx-auto mt-6 max-w-3xl">
      <PageLink to={HOME} className="text-sm text-stone-600 underline">
        ← Events
      </PageLink>
      <h2 className="mt-2 text-xl font-semibold">Common templates</h2>
      <p className="mt-1 text-sm text-stone-600">
        Every space can copy these. Changing one doesn't change the copies made from it.
      </p>
      <ErrorText text={error} />
      {templates === null && !error && <p className="mt-4 text-sm text-stone-500">Loading…</p>}
      {templates && (
        <>
          <TemplateList templates={templates} open={open} onOpen={setOpen} onChange={setTemplates} />
          <Picker label="New template of type" button="Start" onPick={async (type) => setOpen({ type: type as EventType, template: null })}>
            {Object.entries(EVENT_TYPES).map(([type, { name }]) => (
              <option key={type} value={type}>
                {name}
              </option>
            ))}
          </Picker>
        </>
      )}
    </section>
  );
}

export function SpaceTemplates({ spaceId }: { spaceId: number }) {
  const [space, setSpace] = useState<Space | null>(null);
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [common, setCommon] = useState<Template[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Open>(null);

  useEffect(() => {
    api.spaceTemplates(spaceId).then((result) => {
      if (!result.ok) return setError(errorMessage(result));
      setSpace(result.data.space);
      setTemplates(result.data.templates);
      setCommon(result.data.common);
    });
  }, [spaceId]);

  async function copy(from: string) {
    setError(null);
    const result = await api.copyTemplate(spaceId, Number(from));
    if (!result.ok) return setError(errorMessage(result));
    const { template } = result.data;
    setTemplates((list) => [...(list ?? []), template]);
    setOpen({ type: template.type, template });
  }

  const own = (templates ?? []).filter((t) => !t.hidden);
  return (
    <section className="mx-auto mt-6 max-w-3xl">
      <PageLink to={spacePath(spaceId)} className="text-sm text-stone-600 underline">
        ← {space ? <bdi>{space.name}</bdi> : 'The space'}
      </PageLink>
      <h2 className="mt-2 text-xl font-semibold">Templates</h2>
      <p className="mt-1 text-sm text-stone-600">
        An event starts as a copy of one of these. Changing a template doesn't change events made from it.
      </p>
      <ErrorText text={error} />
      {templates === null && !error && <p className="mt-4 text-sm text-stone-500">Loading…</p>}
      {templates && (
        <>
          <TemplateList templates={templates} open={open} onOpen={setOpen} onChange={setTemplates} />
          <Picker label="Add a copy of" button="Copy" onPick={copy}>
            <optgroup label="Common templates">{common.map(templateOption)}</optgroup>
            {own.length > 0 && <optgroup label="This space's templates">{own.map(templateOption)}</optgroup>}
          </Picker>
        </>
      )}
    </section>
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
  onChange: (templates: Template[]) => void;
};

/** The form, when it is open, above the templates; hidden ones come last. */
function TemplateList({ templates, open, onOpen, onChange }: TemplateListProps) {
  function saved(template: Template) {
    const isNew = templates.every((t) => t.id !== template.id);
    onChange(isNew ? [...templates, template] : templates.map((t) => (t.id === template.id ? template : t)));
    onOpen(null);
  }

  const shown = [...templates.filter((t) => !t.hidden), ...templates.filter((t) => t.hidden)];
  return (
    <>
      {open && (
        <TemplateForm
          // Keyed, so opening another template starts the form afresh.
          key={open.template?.id ?? open.type}
          {...open}
          onSaved={saved}
          onClose={() => onOpen(null)}
        />
      )}
      {shown.length === 0 ? (
        <p className="mt-4 text-sm text-stone-600">No templates yet. Add the first one below.</p>
      ) : (
        <ul className={`${PANEL} mt-4 text-sm`}>
          {shown.map((template) => (
            <li
              key={template.id}
              className={`flex items-center gap-3 border-b border-stone-100 px-4 py-3 last:border-0 ${template.hidden ? 'text-stone-500' : ''}`}
            >
              <div>
                <bdi className="font-medium">{template.name}</bdi>
                {template.hidden && <Badge style="bg-stone-200 text-stone-600">hidden</Badge>}
                <p className="mt-0.5 text-stone-600">
                  {EVENT_TYPES[template.type].name} · {priceText(template.settings.price)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpen({ type: template.type, template })}
                aria-label={`Edit: ${template.name}`}
                className="ms-auto underline"
              >
                Edit
              </button>
            </li>
          ))}
        </ul>
      )}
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
    <form onSubmit={pick} className="mt-6 flex flex-wrap items-end gap-2">
      <div className="min-w-0">
        <Field label={label}>
          <select name="picked" required className={`${INPUT} max-w-full bg-white`}>
            {children}
          </select>
        </Field>
      </div>
      <button type="submit" disabled={busy} className={`${SECONDARY} bg-white py-2.5`}>
        {button}
      </button>
    </form>
  );
}
