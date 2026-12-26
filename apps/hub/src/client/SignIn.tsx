import { ErrorText, Field, HINT, INPUT, Page, PANEL, PRIMARY, SMALL_BUTTON, SuccessText, type Failure } from '@merhavia/ui';
import { useState, type FormEvent } from 'react';
import { texts } from '../shared/texts';
import { api, type User } from './api';
import { CodeField, fieldErrors } from './ui';

// Sign-in in two steps: phone number, then the 6-digit code sent by email (docs/DESIGN.md §5).

type Step = { kind: 'phone' } | { kind: 'code'; maskedEmail: string };

/** `continueTo` names the app that sent the person here, which they go back to once signed in. */
export function SignIn({ onSignedIn, continueTo }: { onSignedIn: (user: User) => void; continueTo?: string }) {
  const [step, setStep] = useState<Step>({ kind: 'phone' });
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [failure, setFailure] = useState<Failure | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const errors = fieldErrors(failure, [step.kind]);

  async function sendCode(event?: FormEvent) {
    event?.preventDefault();
    setBusy(true);
    setFailure(null);
    setNotice(null);
    const result = await api.requestCode(phone);
    setBusy(false);
    if (!result.ok) return setFailure(result);
    if (step.kind === 'code') setNotice(texts.code.newSent);
    setCode('');
    setStep({ kind: 'code', maskedEmail: result.data.maskedEmail });
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailure(null);
    setNotice(null);
    const result = await api.verifyCode(phone, code);
    setBusy(false);
    if (!result.ok) return setFailure(result);
    onSignedIn(result.data.user);
  }

  return (
    <Page title={texts.signIn.title}>
      {continueTo && <p className={HINT}>{texts.signIn.continueTo(continueTo)}</p>}

      {step.kind === 'phone' ? (
        <form onSubmit={sendCode} className={`${PANEL} flex flex-col gap-3 p-4`}>
          <Field label={texts.signIn.phone} error={errors.on('phone')}>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              placeholder="050-123-4567"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={INPUT}
            />
          </Field>
          <ErrorText text={errors.rest} />
          <button type="submit" disabled={busy} className={PRIMARY}>
            {busy ? texts.code.sending : texts.code.send}
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className={`${PANEL} flex flex-col gap-3 p-4`}>
          <p>{texts.code.sentTo(step.maskedEmail)}</p>
          <CodeField value={code} error={errors.on('code')} onChange={setCode} />
          <ErrorText text={errors.rest} />
          <SuccessText text={notice} />
          <button type="submit" disabled={busy} className={PRIMARY}>
            {busy ? texts.code.checking : texts.signIn.submit}
          </button>
          <div className="flex flex-wrap justify-between gap-2">
            <button type="button" disabled={busy} onClick={() => sendCode()} className={SMALL_BUTTON}>
              {texts.code.sendNew}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setStep({ kind: 'phone' });
                setFailure(null);
                setNotice(null);
              }}
              className={SMALL_BUTTON}
            >
              {texts.signIn.differentNumber}
            </button>
          </div>
        </form>
      )}
    </Page>
  );
}
