import { MAX_NAME_LENGTH } from '@merhavia/auth';
import {
  Empty,
  ErrorText,
  Field,
  formErrors,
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
} from '@merhavia/ui';
import { isolated } from '@merhavia/ui/format';
import { useState, type FormEvent } from 'react';
import { texts } from '../shared/texts';
import { api, errorMessage, type Me, type Space } from './api';
import { GuestList } from './GuestList';
import { HOME, spaceTemplatesPath } from './paths';

export function SpacePage({ id, me }: { id: number; me: Me }) {
  const loaded = useLoaded(() => api.space(id));
  const [renaming, setRenaming] = useState(false);
  const space = loaded.data?.space;

  return (
    <Page
      wide
      title={space ? isolated(space.name) : null}
      back={{ to: HOME, label: texts.space.back }}
      action={
        space && (
          <div className="flex flex-wrap items-center gap-2">
            {me.isCommunityAdmin && !renaming && (
              <button type="button" onClick={() => setRenaming(true)} className={SMALL_BUTTON}>
                {texts.space.rename}
              </button>
            )}
            {space.canManage && (
              <PageLink to={spaceTemplatesPath(space.id)} className={SECONDARY}>
                {texts.space.templates}
              </PageLink>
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
                if (renamed) loaded.setData({ space: renamed });
                setRenaming(false);
              }}
            />
          )}
          <Empty text={texts.space.noEvents} />
          {space.canManage && <GuestList spaceId={space.id} isCommunityAdmin={me.isCommunityAdmin} />}
        </>
      )}
    </Page>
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
