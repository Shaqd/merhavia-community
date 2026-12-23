import type { Role } from '@merhavia/auth';
import { byHebrewName, ErrorText, INPUT, PANEL } from '@merhavia/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { api, errorMessage, type SpacePerson } from './api';

/**
 * A space's guest list, and the rest of the community to add from: whoever has access to the Events app.
 * Space admins add and remove members. Only community admins appoint space admins or remove them.
 */
export function GuestList({ spaceId, isCommunityAdmin }: { spaceId: number; isCommunityAdmin: boolean }) {
  const [people, setPeople] = useState<SpacePerson[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<ReadonlySet<number>>(new Set());
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.people(spaceId).then((result) => {
      if (result.ok) setPeople(result.data.people);
      else setError(errorMessage(result));
    });
  }, [spaceId]);

  async function setRole(person: SpacePerson, role: Role | null) {
    setError(null);
    setSaving((ids) => new Set(ids).add(person.id));
    const result = await api.setRole(spaceId, person.id, role);
    setSaving((ids) => new Set([...ids].filter((id) => id !== person.id)));
    if (result.ok) {
      const saved = result.data.person;
      setPeople((list) => list && list.map((p) => (p.id === saved.id ? saved : p)));
    } else setError(errorMessage(result));
  }

  if (people === null) {
    return <div className="mt-6">{error ? <ErrorText text={error} /> : <p className="text-sm text-stone-500">Loading…</p>}</div>;
  }

  const sorted = [...people].sort((a, b) => byHebrewName(a.displayName, b.displayName));
  const guests = sorted.filter((p) => p.role !== null);
  const others = sorted.filter((p) => p.role === null && p.access !== 'none');
  const found = others.filter((p) => p.displayName.includes(search.trim()));

  function row(person: SpacePerson, actions: ReactNode) {
    const sharesName = people!.some((p) => p.id !== person.id && p.displayName === person.displayName);
    return (
      <li key={person.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-stone-100 px-3 py-2 last:border-0">
        <span>
          <bdi>{person.displayName}</bdi>
          {sharesName && <span className="text-stone-500"> (phone ends in {person.phoneEnd})</span>}
          {person.role === 'admin' && <Badge style="bg-stone-900 text-white">space admin</Badge>}
          {person.access === 'invited' && <Badge style="bg-amber-100 text-amber-800">hasn't signed up yet</Badge>}
          {person.access === 'none' && <Badge style="bg-stone-200 text-stone-600">no access to Events</Badge>}
        </span>
        <span className="ms-auto flex gap-3 whitespace-nowrap">{actions}</span>
      </li>
    );
  }

  function action(person: SpacePerson, label: string, role: Role | null) {
    return (
      <button
        type="button"
        disabled={saving.has(person.id)}
        onClick={() => setRole(person, role)}
        aria-label={`${label}: ${person.displayName}`}
        className="underline disabled:opacity-60"
      >
        {label}
      </button>
    );
  }

  return (
    <div className="mt-6 flex flex-col gap-3">
      <ErrorText text={error} />
      <div className="grid items-start gap-6 text-sm md:grid-cols-2">
        <section>
          <h3 className="text-base font-semibold">Guest list ({guests.length})</h3>
          <p className="mt-1 text-stone-600">They see this space and its events.</p>
          {guests.length === 0 ? (
            <p className="mt-3 text-stone-500">Nobody yet.</p>
          ) : (
            <ul className={LIST}>
              {guests.map((person) =>
                row(
                  person,
                  <>
                    {isCommunityAdmin &&
                      (person.role === 'admin'
                        ? action(person, 'Remove as admin', 'member')
                        : action(person, 'Make admin', 'admin'))}
                    {(isCommunityAdmin || person.role !== 'admin') && action(person, 'Remove', null)}
                  </>,
                ),
              )}
            </ul>
          )}
        </section>

        <section>
          <h3 className="text-base font-semibold">Add people</h3>
          <p className="mt-1 text-stone-600">Someone missing? A hub admin gives them access to Events first.</p>
          {others.length === 0 ? (
            <p className="mt-3 text-stone-500">Everyone with access to Events is on the list.</p>
          ) : (
            <>
              <input
                type="search"
                aria-label="Search by name"
                placeholder="Search by name"
                dir="auto"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`${INPUT} mt-3 w-full bg-white`}
              />
              {found.length === 0 ? (
                <p className="mt-3 text-stone-500">Nobody by that name.</p>
              ) : (
                <ul className={`${LIST} max-h-96 overflow-y-auto`}>{found.map((person) => row(person, action(person, 'Add', 'member')))}</ul>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

const LIST = `${PANEL} mt-3`;

function Badge({ style, children }: { style: string; children: ReactNode }) {
  return <span className={`ms-2 rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap ${style}`}>{children}</span>;
}
