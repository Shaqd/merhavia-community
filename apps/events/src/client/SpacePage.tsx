import { MAX_NAME_LENGTH } from '@merhavia/auth';
import {
  commonTexts,
  Empty,
  ErrorText,
  Field,
  formErrors,
  HEADING,
  INPUT,
  LoadStatus,
  Page,
  PageLink,
  PANEL,
  PRIMARY,
  SECONDARY,
  SMALL_BUTTON,
  useLoaded,
  type Failure,
  type Result,
} from '@merhavia/ui';
import { isolated } from '@merhavia/ui/format';
import { useState, type FormEvent } from 'react';
import type { SpaceEvent } from '../shared/events';
import { texts } from '../shared/texts';
import { api, errorMessage, type Me, type Space } from './api';
import { EventList } from './EventList';
import { GuestList } from './GuestList';
import { HOME, newEventPath, spaceTemplatesPath } from './paths';

type SpaceAndEvents = { space: Space; upcoming: SpaceEvent[]; past: SpaceEvent[] };

async function loadSpace(id: number): Promise<Result<SpaceAndEvents>> {
  const [space, events] = await Promise.all([api.space(id), api.spaceEvents(id)]);
  if (!space.ok) return space;
  return events.ok ? { ok: true, data: { ...space.data, ...events.data } } : events;
}

export function SpacePage({ id, me }: { id: number; me: Me }) {
  const loaded = useLoaded(() => loadSpace(id));
  const [renaming, setRenaming] = useState(false);
  const { space, upcoming = [], past = [] } = loaded.data ?? {};

  return (
    <Page
      wide
      title={space ? isolated(space.name) : null}
      back={{ to: HOME, label: commonTexts.apps.events }}
      action={
        space && (
          <div className="flex flex-wrap items-center gap-2">
            {me.isCommunityAdmin && !renaming && (
              <button type="button" onClick={() => setRenaming(true)} className={SMALL_BUTTON}>
                {texts.space.rename}
              </button>
            )}
            {space.canManage && (
              <>
                <PageLink to={spaceTemplatesPath(space.id)} className={SECONDARY}>
                  {texts.space.templates}
                </PageLink>
                <PageLink to={newEventPath(space.id)} className={PRIMARY}>
                  {texts.space.newEvent}
                </PageLink>
              </>
            )}
          </div>
        )
      }
    >
      <LoadStatus loaded={loaded} message={errorMessage} />
      {space && (
        <>
          {renaming && (
            <RenameForm
              space={space}
              onDone={(renamed) => {
                if (renamed) loaded.setData((data) => data && { ...data, space: renamed });
                setRenaming(false);
              }}
            />
          )}
          <div className="flex flex-col gap-8">
            <Events title={texts.events.title} events={upcoming} none={space.canManage ? texts.space.noEvents : texts.events.none} />
            {/* Members get only the past events they registered for, often none. */}
            {(space.canManage || past.length > 0) && (
              <Events title={texts.events.pastTitle} events={past} none={texts.events.noPast} />
            )}
            {space.canManage && <GuestList spaceId={space.id} isCommunityAdmin={me.isCommunityAdmin} />}
          </div>
        </>
      )}
    </Page>
  );
}

function Events({ title, events, none }: { title: string; events: SpaceEvent[]; none: string }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className={HEADING}>{title}</h2>
      {events.length === 0 ? <Empty text={none} /> : <EventList events={events} />}
    </section>
  );
}

const FIELDS = { 'invalid-name': 'name' } as const;

function RenameForm({ space, onDone }: { space: Space; onDone: (renamed?: Space) => void }) {
  const [name, setName] = useState(space.name);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const errors = formErrors(failure, FIELDS, errorMessage);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailure(null);
    const result = await api.renameSpace(space.id, name);
    if (result.ok) return onDone(result.data.space);
    setBusy(false);
    setFailure(result);
  }

  return (
    <form onSubmit={save} className={`${PANEL} flex flex-col gap-3 p-4`}>
      <Field label={texts.space.name} error={errors.on('name')}>
        <input
          required
          autoFocus
          onFocus={(e) => e.target.select()}
          dir="auto"
          maxLength={MAX_NAME_LENGTH}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={INPUT}
        />
      </Field>
      <ErrorText text={errors.rest} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={PRIMARY}>
          {busy ? texts.form.saving : texts.form.save}
        </button>
        <button type="button" disabled={busy} onClick={() => onDone()} className={SECONDARY}>
          {texts.form.cancel}
        </button>
      </div>
    </form>
  );
}
