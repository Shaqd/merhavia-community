import type { Role } from '@merhavia/auth';
import {
  Badge,
  byHebrewName,
  DoneMessage,
  Empty,
  ErrorText,
  formatPhone,
  HEADING,
  HINT,
  INPUT,
  LoadStatus,
  PANEL,
  SMALL_BUTTON,
  useLoaded,
  type Done,
} from '@merhavia/ui';
import { useState, type ReactNode } from 'react';
import { texts } from '../shared/texts';
import { api, errorMessage, type SpacePerson } from './api';

/** A phone number, to call by pressing it. */
export function Phone({ number }: { number: string }) {
  return (
    <a href={`tel:${number}`} dir="ltr" className={`${HINT} hover:underline`}>
      {formatPhone(number)}
    </a>
  );
}

/**
 * A space's guest list, and the rest of the community to add from: whoever has access to the Events app.
 * Space admins add and remove members. Only community admins appoint space admins or remove them.
 */
export function GuestList({ spaceId, isCommunityAdmin }: { spaceId: number; isCommunityAdmin: boolean }) {
  const loaded = useLoaded(() => api.people(spaceId));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<ReadonlySet<number>>(new Set());
  const [search, setSearch] = useState('');
  const [done, setDone] = useState<Done | null>(null);

  async function setRole(person: SpacePerson, role: Role | null, isUndo = false) {
    setError(null);
    setSaving((ids) => new Set(ids).add(person.id));
    const result = await api.setRole(spaceId, person.id, role);
    setSaving((ids) => new Set([...ids].filter((id) => id !== person.id)));
    if (!result.ok) return setError(errorMessage(result));
    const saved = result.data.person;
    loaded.setData((data) => data && { people: data.people.map((p) => (p.id === saved.id ? saved : p)) });
    setDone({
      text: texts.guests.changed(saved.displayName, person.role, saved.role),
      undo: isUndo ? undefined : () => setRole(saved, person.role, true),
    });
  }

  if (loaded.data === null) return <LoadStatus loaded={loaded} message={errorMessage} />;

  const { people } = loaded.data;
  const sorted = [...people].sort((a, b) => byHebrewName(a.displayName, b.displayName));
  const guests = sorted.filter((p) => p.role !== null);
  const others = sorted.filter((p) => p.role === null && p.access !== 'none');
  const found = others.filter((p) => p.displayName.includes(search.trim()));

  function row(person: SpacePerson, actions: ReactNode) {
    const sharesName = people.some((p) => p.id !== person.id && p.displayName === person.displayName);
    return (
      <li key={person.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-faint px-3 py-2 last:border-0">
        <span className="flex flex-wrap items-center gap-2">
          <bdi>{person.displayName}</bdi>
          {person.phone !== null && <Phone number={person.phone} />}
          {person.phone === null && sharesName && <span className={HINT}>{texts.guests.phoneEnd(person.phoneEnd)}</span>}
          {person.role === 'admin' && <Badge tone="strong">{texts.guests.spaceAdmin}</Badge>}
          {person.access === 'invited' && <Badge tone="waiting">{texts.guests.invited}</Badge>}
          {person.access === 'none' && <Badge tone="quiet">{texts.guests.noAccess}</Badge>}
        </span>
        <span className="ms-auto flex flex-wrap justify-end gap-2 whitespace-nowrap">{actions}</span>
      </li>
    );
  }

  function action(person: SpacePerson, label: string, role: Role | null) {
    return (
      <button
        type="button"
        disabled={saving.has(person.id)}
        onClick={() => setRole(person, role)}
        aria-label={texts.guests.actionFor(label, person.displayName)}
        className={SMALL_BUTTON}
      >
        {label}
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <ErrorText text={error} />
      <div className="grid items-start gap-6 md:grid-cols-2">
        <section className="flex flex-col gap-3">
          <div>
            <h2 className={HEADING}>{texts.guests.title(guests.length)}</h2>
            <p className={HINT}>{texts.guests.about}</p>
          </div>
          {guests.length === 0 ? (
            <Empty text={texts.guests.nobody} />
          ) : (
            <ul className={PANEL}>
              {guests.map((person) =>
                row(
                  person,
                  <>
                    {isCommunityAdmin &&
                      (person.role === 'admin'
                        ? action(person, texts.guests.removeAdmin, 'member')
                        : action(person, texts.guests.makeAdmin, 'admin'))}
                    {(isCommunityAdmin || person.role !== 'admin') && action(person, texts.guests.remove, null)}
                  </>,
                ),
              )}
            </ul>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <div>
            <h2 className={HEADING}>{texts.guests.addTitle}</h2>
            <p className={HINT}>{texts.guests.addAbout}</p>
          </div>
          {others.length === 0 ? (
            <p className={HINT}>{texts.guests.everyoneAdded}</p>
          ) : (
            <>
              <input
                type="search"
                aria-label={texts.guests.search}
                placeholder={texts.guests.search}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`${INPUT} w-full`}
              />
              {found.length === 0 ? (
                <p className={HINT}>{texts.guests.notFound}</p>
              ) : (
                <ul className={`${PANEL} max-h-96 overflow-y-auto`}>
                  {found.map((person) => row(person, action(person, texts.guests.add, 'member')))}
                </ul>
              )}
            </>
          )}
        </section>
      </div>
      <DoneMessage done={done} onClose={() => setDone(null)} />
    </div>
  );
}
