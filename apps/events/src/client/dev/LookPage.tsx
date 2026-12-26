import {
  AppHeader,
  Badge,
  Confirm,
  DoneMessage,
  Empty,
  ErrorText,
  Field,
  HEADING,
  HINT,
  INPUT,
  LINK,
  Loading,
  LoadStatus,
  NumberField,
  Page,
  PANEL,
  PANEL_LINK,
  PRIMARY,
  SECONDARY,
  SMALL_BUTTON,
  SuccessText,
  type Done,
} from '@merhavia/ui';
import { useState, type ReactNode } from 'react';

// Dev-only page with every shared piece on it, to see a change to packages/ui in one place. "Right to left" turns
// it the way the Hebrew pages will be.

const FAILURE = { ok: false, error: 'network', details: {} } as const;

export function LookPage() {
  const [adults, setAdults] = useState(2);
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState<Done | null>(null);

  function turn() {
    const root = document.documentElement;
    root.dir = root.dir === 'rtl' ? 'ltr' : 'rtl';
  }

  return (
    <>
      <AppHeader app="events" person={{ displayName: 'דנה לוי', isSystemAdmin: true }} />
      <main className="p-4">
        <Page
          title="Every shared piece"
          back={{ to: '/events', label: 'Events' }}
          action={
            <button type="button" onClick={turn} className={SECONDARY}>
              Right to left
            </button>
          }
        >
          <Part name="Buttons">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={PRIMARY}>
                Main
              </button>
              <button type="button" className={SECONDARY}>
                Second
              </button>
              <button type="button" className={SMALL_BUTTON}>
                Small
              </button>
              <button type="button" disabled className={PRIMARY}>
                Disabled
              </button>
            </div>
            <p>
              Text with <a href="#link" className={LINK}>a link</a> in it. <span className={HINT}>And a hint.</span>
            </p>
          </Part>

          <Part name="Fields">
            <Field label="With a hint" hint="What this is for.">
              <input placeholder="050-123-4567" className={INPUT} />
            </Field>
            <Field label="With an error" error="Enter an Israeli mobile number.">
              <input defaultValue="123" className={INPUT} />
            </Field>
            <Field label="A choice">
              <select className={INPUT}>
                <option>Free</option>
                <option>Per person</option>
              </select>
            </Field>
            <NumberField label="Adults" value={adults} min={1} max={10} onChange={setAdults} />
          </Part>

          <Part name="Badges and messages">
            <div className="flex flex-wrap gap-2">
              <Badge tone="strong">strong</Badge>
              <Badge tone="quiet">quiet</Badge>
              <Badge tone="good">good</Badge>
              <Badge tone="waiting">waiting</Badge>
            </div>
            <ErrorText text="Something went wrong." />
            <SuccessText text="A new code is on its way." />
            <Loading />
            <LoadStatus loaded={{ data: null, failure: FAILURE, retry: () => {} }} message={() => "Can't reach the server."} />
          </Part>

          <Empty text="No events yet. Create the first one.">
            <button type="button" className={PRIMARY}>
              New event
            </button>
          </Empty>
          <a href="#row" className={PANEL_LINK}>
            <bdi>על האש מבוגרים</bdi>
            <span className={HINT}>12 people</span>
          </a>

          <Part name="Asking and undoing">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setAsking(true)} className={SECONDARY}>
                Cancel the event
              </button>
              <button
                type="button"
                onClick={() => setDone({ text: 'Dana was removed.', undo: () => setDone({ text: 'Dana is back.' }) })}
                className={SECONDARY}
              >
                Remove Dana
              </button>
            </div>
          </Part>
        </Page>
      </main>
      {asking && (
        <Confirm
          question="Cancel this event?"
          detail="Everyone who registered will see that it was cancelled. This can't be taken back."
          confirm="Cancel the event"
          keep="Keep it"
          onConfirm={() => setAsking(false)}
          onKeep={() => setAsking(false)}
        />
      )}
      <DoneMessage done={done} onClose={() => setDone(null)} />
    </>
  );
}

function Part({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section className={`${PANEL} flex flex-col gap-3 p-4`}>
      <h2 className={HEADING}>{name}</h2>
      {children}
    </section>
  );
}
