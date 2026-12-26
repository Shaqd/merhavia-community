import { MAX_NAME_LENGTH } from '@merhavia/auth';
import {
  byHebrewName,
  Empty,
  ErrorText,
  Field,
  formErrors,
  HEADING,
  HINT,
  INPUT,
  navigate,
  PageLink,
  PANEL,
  PANEL_LINK,
  SECONDARY,
  type Failure,
} from '@merhavia/ui';
import { useState, type FormEvent } from 'react';
import { texts } from '../shared/texts';
import { api, errorMessage, type Me, type Space } from './api';
import { spacePath } from './paths';

/** For organizers, the spaces they manage: every space for a community admin, who can also create one. */
export function YourSpaces({ spaces, me }: { spaces: Space[]; me: Me }) {
  if (spaces.length === 0 && !me.isCommunityAdmin) return null;
  return (
    <section className="mt-4 flex flex-col gap-3">
      <h2 className={HEADING}>{texts.spaces.title}</h2>
      {spaces.length === 0 ? (
        <Empty text={texts.spaces.noneForAdmin} />
      ) : (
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
      {me.isCommunityAdmin && <NewSpace />}
    </section>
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
      <button type="submit" disabled={busy} className={`${SECONDARY} self-start`}>
        {busy ? texts.spaces.creating : texts.spaces.create}
      </button>
    </form>
  );
}
