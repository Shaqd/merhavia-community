import { MAX_NAME_LENGTH } from '@merhavia/auth';
import { ErrorText, INPUT, PageLink, PRIMARY, SECONDARY } from '@merhavia/ui';
import { useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage, type Me, type Space } from './api';
import { GuestList } from './GuestList';
import { HOME, spaceTemplatesPath } from './paths';

export function SpacePage({ id, me }: { id: number; me: Me }) {
  const [space, setSpace] = useState<Space | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);

  useEffect(() => {
    api.space(id).then((result) => {
      if (result.ok) setSpace(result.data.space);
      else setError(errorMessage(result));
    });
  }, [id]);

  return (
    <section className="mx-auto mt-6 max-w-4xl">
      <PageLink to={HOME} className="text-sm text-stone-600 underline">
        ← All spaces
      </PageLink>
      {space === null ? (
        <div className="mt-4">{error ? <ErrorText text={error} /> : <p className="text-sm text-stone-500">Loading…</p>}</div>
      ) : (
        <>
          {renaming ? (
            <RenameForm
              space={space}
              onDone={(renamed) => {
                if (renamed) setSpace(renamed);
                setRenaming(false);
              }}
            />
          ) : (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <h2 className="text-xl font-semibold">
                <bdi>{space.name}</bdi>
              </h2>
              {me.isCommunityAdmin && (
                <button type="button" onClick={() => setRenaming(true)} className="text-sm underline">
                  Rename
                </button>
              )}
            </div>
          )}
          <p className="mt-2 text-sm text-stone-600">No events yet.</p>
          {space.canManage && (
            <PageLink to={spaceTemplatesPath(space.id)} className="mt-2 inline-block text-sm underline">
              Templates
            </PageLink>
          )}
          {space.canManage && <GuestList spaceId={space.id} isCommunityAdmin={me.isCommunityAdmin} />}
        </>
      )}
    </section>
  );
}

function RenameForm({ space, onDone }: { space: Space; onDone: (renamed?: Space) => void }) {
  const [name, setName] = useState(space.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await api.renameSpace(space.id, name);
    if (result.ok) return onDone(result.data.space);
    setBusy(false);
    setError(errorMessage(result));
  }

  return (
    <form onSubmit={save} className="mt-2 flex flex-wrap items-center gap-2">
      <input
        required
        autoFocus
        onFocus={(e) => e.target.select()}
        aria-label="Name of the space"
        dir="auto"
        maxLength={MAX_NAME_LENGTH}
        value={name}
        onChange={(e) => setName(e.target.value)}
        className={`${INPUT} min-w-0 flex-1 bg-white`}
      />
      <button type="submit" disabled={busy} className={PRIMARY}>
        {busy ? 'Saving…' : 'Save'}
      </button>
      <button type="button" disabled={busy} onClick={() => onDone()} className={SECONDARY}>
        Cancel
      </button>
      <ErrorText text={error} />
    </form>
  );
}
