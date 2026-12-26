import { MAX_NAME_LENGTH } from '@merhavia/auth';
import {
  byHebrewName,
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
  PANEL_LINK,
  PRIMARY,
  useLoaded,
  type Failure,
} from '@merhavia/ui';
import { useState, type FormEvent } from 'react';
import { texts } from '../shared/texts';
import { api, errorMessage, type Me } from './api';
import { spacePath } from './paths';

/** The app's main page: the spaces this person can see. Community admins see all of them. */
export function Spaces({ me }: { me: Me }) {
  const loaded = useLoaded(api.spaces);
  const spaces = loaded.data?.spaces;

  return (
    <Page title={texts.spaces.title}>
      <LoadStatus loaded={loaded} message={errorMessage} />
      {spaces?.length === 0 && <Empty text={me.isCommunityAdmin ? texts.spaces.noneForAdmin : texts.spaces.none} />}
      {spaces && spaces.length > 0 && (
        <ul className="flex flex-col gap-2">
          {[...spaces].sort((a, b) => byHebrewName(a.name, b.name)).map((space) => (
            <li key={space.id}>
              <PageLink to={spacePath(space.id)} className={PANEL_LINK}>
                <bdi className="font-medium">{space.name}</bdi>
                {space.guests !== undefined && (
                  <span className={`${HINT} whitespace-nowrap`}>{texts.spaces.people(space.guests)}</span>
                )}
              </PageLink>
            </li>
          ))}
        </ul>
      )}
      {me.isCommunityAdmin && spaces && <NewSpace />}
    </Page>
  );
}

const FIELDS = { 'invalid-name': 'name' } as const;

function NewSpace() {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const errors = formErrors(failure, FIELDS, errorMessage);

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailure(null);
    const result = await api.createSpace(name);
    if (result.ok) return navigate(spacePath(result.data.space.id));
    setBusy(false);
    setFailure(result);
  }

  return (
    <form onSubmit={create} className={`${PANEL} flex flex-col gap-3 p-4`}>
      <Field label={texts.spaces.newName} hint={texts.spaces.newHint} error={errors.on('name')}>
        <input
          required
          dir="auto"
          maxLength={MAX_NAME_LENGTH}
          placeholder={texts.spaces.newExample}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={INPUT}
        />
      </Field>
      <ErrorText text={errors.rest} />
      <button type="submit" disabled={busy} className={`${PRIMARY} self-start`}>
        {busy ? texts.spaces.creating : texts.spaces.create}
      </button>
    </form>
  );
}
