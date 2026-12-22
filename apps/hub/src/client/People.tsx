import { APPS, isAppId } from '@merhavia/auth';
import { useEffect, useState, type FormEvent } from 'react';
import { api, type BackupInfo, type NewLink, type Person, type Role, type User } from './api';
import { ErrorText, errorMessage, formatPhone, INPUT, PageLink, PRIMARY, SECONDARY } from './ui';

// Hub admins manage people here (docs/DESIGN.md §5): add someone and send them an invite link on
// WhatsApp, edit their name, phone and app access, disable them, or make a one-time sign-in link.
// Desktop-first, but usable on a phone.

type Panel = { kind: 'none' } | { kind: 'new' } | { kind: 'edit'; id: number };
type ShownLink = { person: Person; link: NewLink };

const byName = new Intl.Collator('he').compare;

export function People({ me }: { me: User }) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>({ kind: 'none' });
  const [shownLink, setShownLink] = useState<ShownLink | null>(null);

  useEffect(() => {
    api.people().then((result) => {
      if (result.ok) setPeople(result.data.people);
      else setLoadError(errorMessage(result));
    });
  }, []);

  function saved(person: Person) {
    setPeople((list) => [...(list ?? []).filter((p) => p.id !== person.id), person]);
  }

  function open(next: Panel) {
    setPanel(next);
    setShownLink(null);
  }

  const editing = panel.kind === 'edit' ? people?.find((p) => p.id === panel.id) : undefined;

  return (
    <section className="mx-auto mt-6 max-w-5xl">
      <PageLink to="/" className="text-sm text-stone-600 underline">
        ← Home
      </PageLink>
      <div className="mt-2 flex items-center justify-between">
        <h2 className="text-xl font-semibold">People</h2>
        <button type="button" onClick={() => open({ kind: 'new' })} className={PRIMARY}>
          Add person
        </button>
      </div>
      <BackupStatus />

      {panel.kind !== 'none' && (
        <PersonForm
          key={panel.kind === 'edit' ? panel.id : 'new'}
          person={editing ?? null}
          me={me}
          onSaved={(person, link) => {
            saved(person);
            setPanel({ kind: 'edit', id: person.id });
            setShownLink(link ? { person, link } : null);
          }}
          onLink={(person, link) => setShownLink({ person, link })}
          onClose={() => open({ kind: 'none' })}
        />
      )}
      {shownLink && <LinkBox {...shownLink} />}

      {loadError && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {loadError}
        </p>
      )}
      {people === null && !loadError && <p className="mt-4 text-sm text-stone-500">Loading…</p>}
      {people !== null && (
        <div className="mt-4 overflow-x-auto rounded-lg border border-stone-200 bg-white">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                {['Name', 'Phone', 'Email', 'Status', 'Access', ''].map((heading) => (
                  <th key={heading} className="px-3 py-2 text-start font-medium">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...people]
                .sort((a, b) => byName(a.displayName, b.displayName))
                .map((person) => (
                  <tr key={person.id} className="border-b border-stone-100 last:border-0">
                    <td className="px-3 py-2 whitespace-nowrap">
                      <bdi>{person.displayName}</bdi>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap" dir="ltr">
                      {formatPhone(person.phone)}
                    </td>
                    <td className="px-3 py-2">{person.email ?? '—'}</td>
                    <td className="px-3 py-2">
                      <StatusBadge status={person.status} />
                    </td>
                    <td className="px-3 py-2">{accessText(person)}</td>
                    <td className="px-3 py-2 text-end">
                      <button type="button" onClick={() => open({ kind: 'edit', id: person.id })} className="underline">
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function PersonForm({
  person,
  me,
  onSaved,
  onLink,
  onClose,
}: {
  person: Person | null;
  me: User;
  onSaved: (person: Person, link?: NewLink) => void;
  onLink: (person: Person, link: NewLink) => void;
  onClose: () => void;
}) {
  const [displayName, setDisplayName] = useState(person?.displayName ?? '');
  const [phone, setPhone] = useState(person ? formatPhone(person.phone) : '');
  const [eventsRole, setEventsRole] = useState<Role | ''>(roleOf(person, 'events') ?? '');
  const [hubAdmin, setHubAdmin] = useState(roleOf(person, 'hub') === 'admin');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isMe = person?.id === me.id;

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const changes = { displayName, phone, roles: { events: eventsRole || null, hub: hubAdmin ? ('admin' as const) : null } };
    if (person === null) {
      const result = await api.createPerson(changes);
      setBusy(false);
      return result.ok ? onSaved(result.data.person, result.data.link) : setError(errorMessage(result));
    }
    const result = await api.updatePerson(person.id, changes);
    setBusy(false);
    if (result.ok) onSaved(result.data.person);
    else setError(errorMessage(result));
  }

  async function setDisabled(disabled: boolean) {
    if (person === null) return;
    setBusy(true);
    setError(null);
    const result = await api.updatePerson(person.id, { disabled });
    setBusy(false);
    if (result.ok) onSaved(result.data.person);
    else setError(errorMessage(result));
  }

  async function makeLink() {
    if (person === null) return;
    setBusy(true);
    setError(null);
    const result = await api.createLink(person.id);
    setBusy(false);
    if (result.ok) onLink(person, result.data.link);
    else setError(errorMessage(result));
  }

  return (
    <form onSubmit={save} className="mt-4 flex flex-col gap-4 rounded-lg border border-stone-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{person === null ? 'Add a person' : <bdi>{person.displayName}</bdi>}</h3>
        {person && <StatusBadge status={person.status} />}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Name
          <input required dir="auto" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className={INPUT} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Phone number
          <input
            type="tel"
            required
            dir="ltr"
            placeholder="050-123-4567"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={INPUT}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {APPS.events.name}
          <select value={eventsRole} onChange={(e) => setEventsRole(e.target.value as Role | '')} className={INPUT}>
            <option value="">No access</option>
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <label className="flex items-center gap-2 self-end py-2 text-sm font-medium">
          <input type="checkbox" checked={hubAdmin} disabled={isMe} onChange={(e) => setHubAdmin(e.target.checked)} />
          Hub admin: manages people
          {isMe && <span className="font-normal text-stone-500">(not for yourself)</span>}
        </label>
      </div>

      <ErrorText text={error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={PRIMARY}>
          {busy ? 'Saving…' : person === null ? 'Add and make invite link' : 'Save'}
        </button>
        {person && person.status !== 'disabled' && (
          <button type="button" disabled={busy} onClick={makeLink} className={SECONDARY}>
            {person.status === 'invited' ? 'New invite link' : 'One-time sign-in link'}
          </button>
        )}
        {person && !isMe && (
          <button type="button" disabled={busy} onClick={() => setDisabled(person.status !== 'disabled')} className={SECONDARY}>
            {person.status === 'disabled' ? 'Enable' : 'Disable'}
          </button>
        )}
        <button type="button" onClick={onClose} className={`${SECONDARY} ms-auto`}>
          Close
        </button>
      </div>
      {person?.status === 'active' && (
        <p className="text-xs text-stone-500">
          A one-time sign-in link is for when email isn't working. Anyone with it can sign in as this person once,
          within 24 hours.
        </p>
      )}
    </form>
  );
}

/** The link to send, with a copy button and a WhatsApp message to the person's number. */
function LinkBox({ person, link }: ShownLink) {
  const [copied, setCopied] = useState(false);
  const url = `${location.origin}/link#${link.token}`;
  const until = new Date(link.expiresAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const invite = link.purpose === 'invite';
  const message = invite
    ? `Hi ${person.displayName}, here is your link to join Merhavia Community: ${url}`
    : `Hi ${person.displayName}, here is a link to sign in to Merhavia Community. It works once, until ${until}: ${url}`;
  const whatsapp = `https://wa.me/${person.phone.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;

  return (
    <div className="mt-4 rounded-lg border border-green-300 bg-green-50 p-4 text-sm">
      <p>
        {invite ? 'Invite link' : 'One-time sign-in link'} for <bdi className="font-medium">{person.displayName}</bdi>,
        valid until {until}. Send it only to them.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <input
          readOnly
          aria-label="Link"
          dir="ltr"
          value={url}
          onFocus={(e) => e.target.select()}
          className={`${INPUT} min-w-0 flex-1 bg-white text-sm`}
        />
        <button
          type="button"
          // If the browser refuses clipboard access, the link is still in the box to copy by hand.
          onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => setCopied(false))}
          className={SECONDARY}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
        <a href={whatsapp} target="_blank" rel="noreferrer" className={`${PRIMARY} text-sm`}>
          Send on WhatsApp
        </a>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: Person['status'] }) {
  const style = {
    active: 'bg-green-100 text-green-800',
    invited: 'bg-amber-100 text-amber-800',
    disabled: 'bg-stone-200 text-stone-600',
  }[status];
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${style}`}>{status}</span>;
}

function roleOf(person: Person | null, app: string): Role | null {
  return person?.memberships.find((m) => m.app === app)?.role ?? null;
}

function accessText(person: Person): string {
  const parts = person.memberships.map((m) => `${isAppId(m.app) ? APPS[m.app].name : m.app} ${m.role}`);
  return parts.length > 0 ? parts.join(', ') : '—';
}

// The nightly backup can fail without anyone noticing, so admins see when the last one ran.
const BACKUP_STALE_HOURS = 48;

function BackupStatus() {
  const [status, setStatus] = useState<{ latest: BackupInfo | null; stale: boolean } | null>(null);

  useEffect(() => {
    api.latestBackup().then((result) => {
      if (!result.ok) return;
      const { latest } = result.data;
      const age = latest ? Date.now() - Date.parse(latest.takenAt) : 0;
      setStatus({ latest, stale: age > BACKUP_STALE_HOURS * 3600 * 1000 });
    });
  }, []);

  if (status === null) return null;
  const { latest, stale } = status;
  if (latest === null) {
    return <p className="mt-1 text-sm text-stone-600">No backups yet. One runs every night at 01:30 UTC.</p>;
  }
  const when = new Date(latest.takenAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const size = `${Math.max(1, Math.round(latest.bytes / 1024))} KB`;
  return stale ? (
    <p role="alert" className="mt-1 text-sm text-red-700">
      The last backup is from {when}. Backups run nightly, so check the hub Worker's logs (docs/DEPLOY.md).
    </p>
  ) : (
    <p className="mt-1 text-sm text-stone-600">
      Last backup: {when} · {size}
    </p>
  );
}
