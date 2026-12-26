import { ErrorText, HEADING, HINT, PANEL, SECONDARY } from '@merhavia/ui';
import { useState, type ReactNode } from 'react';
import { canRegister, isComing, type EventDetails, type Registration } from '../shared/events';
import type { Price } from '../shared/settings';
import { priceText, texts } from '../shared/texts';
import type { Me } from './api';
import { RegistrationForm, type ChangeRegistration } from './RegistrationForm';

/** The person's own place in an event: registering, how many are coming with them, and what they owe. */
export function MyRegistration({ details, me, change }: { details: EventDetails; me: Me; change: ChangeRegistration }) {
  const { event, organizers } = details;
  const { mine, isPast, status, settings } = event;
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === 'draft') return null;
  if (status === 'cancelled') return mine && <Box>{<p>{texts.registration.eventCancelled}</p>}</Box>;
  const canChange = canRegister(event);
  const coming = isComing(mine) ? mine : null;

  if (canChange && (editing || !coming)) {
    return (
      <Box>
        {mine?.isCancelled && <p>{texts.registration.cancelledCanReturn}</p>}
        <RegistrationForm
          price={mine?.price ?? settings.price}
          household={mine}
          submitLabel={coming ? texts.form.save : texts.registration.register}
          save={(household) => change(me, coming, household)}
          onClose={coming ? () => setEditing(false) : undefined}
        />
      </Box>
    );
  }

  if (!coming) {
    if (mine) return <Box>{<p>{texts.registration.cancelled}</p>}</Box>;
    if (isPast) return null;
    // A community admin sees every space, also those they aren't in.
    const isOutside = event.canManage && !event.isGuest;
    return <Box>{<p>{isOutside ? texts.registration.notAGuest : texts.registration.closed(organizers)}</p>}</Box>;
  }

  async function cancel() {
    setError(await change(me, coming, null));
  }

  return (
    <Box>
      <p className="font-medium">{texts.registration.coming(coming, isPast)}</p>
      <Owed registration={coming} price={settings.price} />
      {coming.addedBy && <p className={HINT}>{texts.registration.addedBy(coming.addedBy)}</p>}
      <ErrorText text={error} />
      {canChange ? (
        <>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setEditing(true)} className={SECONDARY}>
              {texts.registration.change}
            </button>
            <button type="button" onClick={cancel} className={SECONDARY}>
              {texts.registration.cancel}
            </button>
          </div>
          {event.isRegistrationOpen && <p className={HINT}>{texts.registration.until(event.registerBy ?? event.day)}</p>}
        </>
      ) : (
        !isPast && <p className={HINT}>{texts.registration.closed(organizers)}</p>
      )}
    </Box>
  );
}

function Box({ children }: { children: ReactNode }) {
  return (
    <section className={`${PANEL} flex flex-col gap-3 p-4`}>
      <h2 className={HEADING}>{texts.registration.title}</h2>
      {children}
    </section>
  );
}

/** What they owe, unless it is nothing. It says so when the event's price isn't the one they pay by. */
function Owed({ registration: { owed, price }, price: current }: { registration: Registration; price: Price }) {
  const text = priceText(price);
  return (
    <>
      {owed > 0 && <p>{texts.registration.owes(owed)}</p>}
      {text !== priceText(current) && <p className={HINT}>{texts.registration.firstPrice(text)}</p>}
    </>
  );
}
