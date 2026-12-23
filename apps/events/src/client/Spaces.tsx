import { APPS, MAX_NAME_LENGTH } from '@merhavia/auth';
import { byHebrewName, ErrorText, Field, INPUT, navigate, PageLink, PANEL, PRIMARY } from '@merhavia/ui';
import { useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage, type Me, type Space } from './api';
import { COMMON_TEMPLATES, spacePath } from './paths';

/** The app's main page: the spaces this person can see. Community admins see all of them. */
export function Spaces({ me }: { me: Me }) {
  const [spaces, setSpaces] = useState<Space[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.spaces().then((result) => {
      if (result.ok) setSpaces(result.data.spaces);
      else setError(errorMessage(result));
    });
  }, []);

  return (
    <section className="mx-auto mt-6 max-w-2xl">
      <h2 className="text-xl font-semibold">
        Hi, <bdi>{me.displayName}</bdi>
      </h2>
      <ErrorText text={error} />
      {spaces === null && !error && <p className="mt-4 text-sm text-stone-500">Loading…</p>}
      {spaces?.length === 0 && (
        <p className="mt-4 text-sm text-stone-600">
          {me.isCommunityAdmin
            ? 'No event spaces yet. Create the first one below, e.g. "Adults BBQ".'
            : "You're not in any event space yet. An admin can add you."}
        </p>
      )}
      {spaces !== null && spaces.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {[...spaces].sort((a, b) => byHebrewName(a.name, b.name)).map((space) => (
            <li key={space.id}>
              <PageLink
                to={spacePath(space.id)}
                className={`${PANEL} flex items-center justify-between gap-3 p-4`}
              >
                <bdi className="font-medium">{space.name}</bdi>
                {space.guests !== undefined && (
                  <span className="text-sm whitespace-nowrap text-stone-500">
                    {space.guests} {space.guests === 1 ? 'person' : 'people'}
                  </span>
                )}
              </PageLink>
            </li>
          ))}
        </ul>
      )}
      {me.isCommunityAdmin && spaces !== null && <NewSpace />}
      <p className="mt-6 flex gap-4 text-sm">
        {me.isAppAdmin && (
          <PageLink to={COMMON_TEMPLATES} className="underline">
            Common templates
          </PageLink>
        )}
        <a href={APPS.hub.path} className="underline">
          Community hub
        </a>
      </p>
    </section>
  );
}

function NewSpace() {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await api.createSpace(name);
    if (result.ok) return navigate(spacePath(result.data.space.id));
    setBusy(false);
    setError(errorMessage(result));
  }

  return (
    <form onSubmit={create} className={`${PANEL} mt-6 flex flex-col gap-2 p-4`}>
      <Field label="New event space">
        <input
          required
          dir="auto"
          maxLength={MAX_NAME_LENGTH}
          placeholder="Adults BBQ"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={INPUT}
        />
      </Field>
      <p className="text-xs text-stone-500">One group's events, with its own guest list, admins and history.</p>
      <ErrorText text={error} />
      <button type="submit" disabled={busy} className={`${PRIMARY} self-start`}>
        {busy ? 'Creating…' : 'Create'}
      </button>
    </form>
  );
}
