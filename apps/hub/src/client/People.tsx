import { isAppId, isSystemAdmin, type Role } from '@merhavia/auth';
import {
  Badge,
  byHebrewName,
  commonTexts,
  DoneMessage,
  ErrorText,
  Field,
  HEADING,
  HINT,
  INPUT,
  LoadStatus,
  Page,
  PANEL,
  PRIMARY,
  SECONDARY,
  SMALL_BUTTON,
  SUCCESS_PANEL,
  useLoaded,
  type Done,
  type Failure,
} from '@merhavia/ui';
import { useEffect, useState, type FormEvent } from 'react';
import { texts } from '../shared/texts';
import { api, type BackupInfo, type NewLink, type Person, type User } from './api';
import { appPage, linkUrl } from './next';
import { errorMessage, fieldErrors, formatPhone } from './ui';

// System admins manage people here (docs/DESIGN.md §5): add someone and send them an invite link on
// WhatsApp, edit their name, phone and app access, disable them, or make a one-time sign-in link.
// Desktop-first, but usable on a phone.

type Panel = { kind: 'none' } | { kind: 'new' } | { kind: 'edit'; id: number };
type ShownLink = { person: Person; link: NewLink };

export function People({ me }: { me: User }) {
  const loaded = useLoaded(api.people);
  const people = loaded.data?.people ?? null;
  const [panel, setPanel] = useState<Panel>({ kind: 'none' });
  const [shownLink, setShownLink] = useState<ShownLink | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [undoFailure, setUndoFailure] = useState<Failure | null>(null);

  function saved(person: Person) {
    loaded.setData((data) => ({ people: [...(data?.people ?? []).filter((p) => p.id !== person.id), person] }));
  }

  function open(next: Panel) {
    setPanel(next);
    setShownLink(null);
    setUndoFailure(null);
  }

  /** Disabling and enabling don't ask first: they are done at once, and can be undone. */
  function disabledChanged(person: Person, isUndo = false) {
    const isDisabled = person.status === 'disabled';
    setUndoFailure(null);
    // Disabling someone ends the links they were sent.
    if (isDisabled) setShownLink((shown) => (shown?.person.id === person.id ? null : shown));
    setDone({
      text: isDisabled ? texts.people.disabled(person.displayName) : texts.people.enabled(person.displayName),
      undo: isUndo ? undefined : () => undo(person),
    });
  }

  async function undo(person: Person) {
    const result = await api.updatePerson(person.id, { disabled: person.status !== 'disabled' });
    if (!result.ok) return setUndoFailure(result);
    saved(result.data.person);
    disabledChanged(result.data.person, true);
  }

  const editing = panel.kind === 'edit' ? people?.find((p) => p.id === panel.id) : undefined;

  return (
    <Page
      title={texts.people.title}
      back={{ to: '/', label: texts.people.back }}
      action={
        <button type="button" onClick={() => open({ kind: 'new' })} className={PRIMARY}>
          {texts.people.add}
        </button>
      }
      wide
    >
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
          onDisabledChange={disabledChanged}
          onLink={(person, link) => setShownLink({ person, link })}
          onClose={() => open({ kind: 'none' })}
        />
      )}
      {shownLink && <LinkBox key={shownLink.link.token} {...shownLink} />}

      <ErrorText text={undoFailure && errorMessage(undoFailure)} />
      <LoadStatus loaded={loaded} message={errorMessage} />
      {people !== null && (
        <div className={`${PANEL} overflow-x-auto`}>
          <table className="w-full text-start text-sm">
            <thead className="border-b border-line bg-ground text-soft">
              <tr>
                {[...Object.values(texts.people.columns), ''].map((heading) => (
                  <th key={heading} className="px-3 py-2 text-start font-medium">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...people]
                .sort((a, b) => byHebrewName(a.displayName, b.displayName))
                .map((person) => (
                  <tr key={person.id} className="border-b border-faint last:border-0">
                    <td className="px-3 py-2 whitespace-nowrap">
                      <bdi>{person.displayName}</bdi>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <bdi dir="ltr">{formatPhone(person.phone)}</bdi>
                    </td>
                    <td className="px-3 py-2">{person.email ?? '—'}</td>
                    <td className="px-3 py-2">
                      <StatusBadge status={person.status} />
                    </td>
                    <td className="px-3 py-2">{accessText(person)}</td>
                    <td className="px-3 py-2 text-end">
                      <button type="button" onClick={() => open({ kind: 'edit', id: person.id })} className={SMALL_BUTTON}>
                        {texts.people.edit}
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
      <DoneMessage done={done} onClose={() => setDone(null)} />
    </Page>
  );
}

function PersonForm({
  person,
  me,
  onSaved,
  onDisabledChange,
  onLink,
  onClose,
}: {
  person: Person | null;
  me: User;
  onSaved: (person: Person, link?: NewLink) => void;
  onDisabledChange: (person: Person) => void;
  onLink: (person: Person, link: NewLink) => void;
  onClose: () => void;
}) {
  const [displayName, setDisplayName] = useState(person?.displayName ?? '');
  const [phone, setPhone] = useState(person ? formatPhone(person.phone) : '');
  const [eventsRole, setEventsRole] = useState<Role | ''>(roleOf(person, 'events') ?? '');
  const [systemAdmin, setSystemAdmin] = useState(person !== null && isSystemAdmin(person));
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const errors = fieldErrors(failure, ['name', 'phone', 'role']);
  const isMe = person?.id === me.id;

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailure(null);
    const changes = { displayName, phone, roles: { events: eventsRole || null, hub: systemAdmin ? ('admin' as const) : null } };
    if (person === null) {
      const result = await api.createPerson(changes);
      setBusy(false);
      return result.ok ? onSaved(result.data.person, result.data.link) : setFailure(result);
    }
    const result = await api.updatePerson(person.id, changes);
    setBusy(false);
    if (result.ok) onSaved(result.data.person);
    else setFailure(result);
  }

  async function setDisabled(disabled: boolean) {
    if (person === null) return;
    setBusy(true);
    setFailure(null);
    const result = await api.updatePerson(person.id, { disabled });
    setBusy(false);
    if (!result.ok) return setFailure(result);
    onSaved(result.data.person);
    onDisabledChange(result.data.person);
  }

  async function makeLink() {
    if (person === null) return;
    setBusy(true);
    setFailure(null);
    const result = await api.createLink(person.id);
    setBusy(false);
    if (result.ok) onLink(person, result.data.link);
    else setFailure(result);
  }

  const saveLabel = person === null ? texts.personForm.addAndInvite : texts.personForm.save;

  return (
    <form onSubmit={save} className={`${PANEL} flex flex-col gap-4 p-4`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className={HEADING}>{person === null ? texts.personForm.addTitle : <bdi>{person.displayName}</bdi>}</h2>
        {person && <StatusBadge status={person.status} />}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={texts.personForm.name} error={errors.on('name')}>
          <input required dir="auto" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className={INPUT} />
        </Field>
        <Field label={texts.personForm.phone} error={errors.on('phone')}>
          <input
            type="tel"
            required
            dir="ltr"
            placeholder="050-123-4567"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={INPUT}
          />
        </Field>
        <Field label={commonTexts.apps.events} error={errors.on('role')}>
          {/* A system admin is an admin here too. The role they were given is kept, in case they stop being one. */}
          <select
            value={systemAdmin ? 'admin' : eventsRole}
            disabled={systemAdmin}
            onChange={(e) => setEventsRole(e.target.value as Role | '')}
            className={INPUT}
          >
            <option value="">{texts.personForm.noAccess}</option>
            <option value="member">{texts.personForm.member}</option>
            <option value="admin">{texts.personForm.admin}</option>
          </select>
        </Field>
        <label className="flex min-h-11 items-center gap-2 self-end font-medium">
          <input type="checkbox" checked={systemAdmin} disabled={isMe} onChange={(e) => setSystemAdmin(e.target.checked)} />
          {texts.personForm.systemAdmin}
          {isMe && <span className={`${HINT} font-normal`}>{texts.personForm.notForYourself}</span>}
        </label>
      </div>

      <ErrorText text={errors.rest} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={PRIMARY}>
          {busy ? texts.personForm.saving : saveLabel}
        </button>
        {person && person.status !== 'disabled' && (
          <button type="button" disabled={busy} onClick={makeLink} className={SECONDARY}>
            {person.status === 'invited' ? texts.personForm.newInviteLink : texts.personForm.signInLink}
          </button>
        )}
        {person && !isMe && (
          <button type="button" disabled={busy} onClick={() => setDisabled(person.status !== 'disabled')} className={SECONDARY}>
            {person.status === 'disabled' ? texts.personForm.enable : texts.personForm.disable}
          </button>
        )}
        <button type="button" onClick={onClose} className={`${SECONDARY} ms-auto`}>
          {texts.personForm.close}
        </button>
      </div>
      {person?.status === 'active' && <p className={HINT}>{texts.personForm.signInLinkHint}</p>}
    </form>
  );
}

/**
 * The link to send, with a copy button and a WhatsApp message to the person's number. It can lead on to a page,
 * such as the event the person is invited for.
 */
function LinkBox({ person, link }: ShownLink) {
  const [copied, setCopied] = useState(false);
  const [leadsTo, setLeadsTo] = useState('');
  const next = leadsTo.trim() === '' ? null : appPage(leadsTo.trim(), location.origin);
  const url = linkUrl(link.token, next, location.origin);
  const invite = link.purpose === 'invite';
  const about = invite ? texts.linkBox.invite : texts.linkBox.signIn;
  const message = invite
    ? texts.whatsapp.invite(person.displayName, url)
    : texts.whatsapp.signIn(person.displayName, link.expiresAt, url);
  const whatsapp = `https://wa.me/${person.phone.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;

  return (
    <div className={`${SUCCESS_PANEL} flex flex-col gap-2 p-4`}>
      <p>{about(person.displayName, link.expiresAt)}</p>
      <Field
        label={texts.linkBox.leadsTo}
        hint={texts.linkBox.leadsToHint}
        error={leadsTo.trim() !== '' && next === null ? texts.linkBox.leadsNowhere : null}
      >
        <input
          type="text"
          inputMode="url"
          dir="ltr"
          value={leadsTo}
          onChange={(e) => {
            setLeadsTo(e.target.value);
            setCopied(false); // the link just changed
          }}
          className={INPUT}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <input
          readOnly
          aria-label={texts.linkBox.label}
          dir="ltr"
          value={url}
          onFocus={(e) => e.target.select()}
          className={`${INPUT} flex-1 basis-60`}
        />
        <button
          type="button"
          // If the browser refuses clipboard access, the link is still in the box to copy by hand.
          onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => setCopied(false))}
          className={SECONDARY}
        >
          {copied ? texts.linkBox.copied : texts.linkBox.copy}
        </button>
        <a href={whatsapp} target="_blank" rel="noreferrer" className={PRIMARY}>
          {texts.linkBox.whatsapp}
        </a>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: Person['status'] }) {
  const tone = { active: 'good', invited: 'waiting', disabled: 'quiet' } as const;
  return <Badge tone={tone[status]}>{texts.people.status[status]}</Badge>;
}

function roleOf(person: Person | null, app: string): Role | null {
  return person?.memberships.find((m) => m.app === app)?.role ?? null;
}

function accessText(person: Person): string {
  if (isSystemAdmin(person)) return texts.people.systemAdmin;
  const parts = person.memberships.map((m) => texts.people.access(isAppId(m.app) ? commonTexts.apps[m.app] : m.app, m.role));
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
  if (latest === null) return <p className={HINT}>{texts.backup.none}</p>;
  if (stale) return <ErrorText text={texts.backup.stale(latest.takenAt)} />;
  return <p className={HINT}>{texts.backup.last(latest.takenAt, Math.max(1, Math.round(latest.bytes / 1024)))}</p>;
}
