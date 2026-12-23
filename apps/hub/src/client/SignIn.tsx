import { CARD, ErrorText, INPUT, LINK, PRIMARY } from '@merhavia/ui';
import { useState, type FormEvent } from 'react';
import { api, type User } from './api';
import { CodeField, errorMessage } from './ui';

// Sign-in in two steps: phone number, then the 6-digit code sent by email (docs/DESIGN.md §5).

type Step = { kind: 'phone' } | { kind: 'code'; maskedEmail: string };

/** `continueTo` names the app that sent the person here, which they go back to once signed in. */
export function SignIn({ onSignedIn, continueTo }: { onSignedIn: (user: User) => void; continueTo?: string }) {
  const [step, setStep] = useState<Step>({ kind: 'phone' });
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function sendCode(event?: FormEvent) {
    event?.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await api.requestCode(phone);
    setBusy(false);
    if (!result.ok) return setError(errorMessage(result));
    if (step.kind === 'code') setNotice('A new code is on its way.');
    setCode('');
    setStep({ kind: 'code', maskedEmail: result.data.maskedEmail });
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await api.verifyCode(phone, code);
    setBusy(false);
    if (!result.ok) return setError(errorMessage(result));
    onSignedIn(result.data.user);
  }

  return (
    <section className={CARD}>
      <h2 className="text-xl font-semibold">Sign in</h2>
      {continueTo && <p className="mt-1 text-sm text-stone-600">to continue to {continueTo}</p>}

      {step.kind === 'phone' ? (
        <form onSubmit={sendCode} className="mt-4 flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Phone number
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
          </label>
          <ErrorText text={error} />
          <button type="submit" disabled={busy} className={PRIMARY}>
            {busy ? 'Sending…' : 'Send code'}
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className="mt-4 flex flex-col gap-3">
          <p className="text-sm text-stone-700">
            We sent a 6-digit code to <bdi className="font-medium">{step.maskedEmail}</bdi>. If you don't see it,
            check your spam folder.
          </p>
          <CodeField value={code} onChange={setCode} />
          <ErrorText text={error} />
          {notice && <p className="text-sm text-green-700">{notice}</p>}
          <button type="submit" disabled={busy} className={PRIMARY}>
            {busy ? 'Checking…' : 'Sign in'}
          </button>
          <div className="flex justify-between text-sm">
            <button type="button" disabled={busy} onClick={() => sendCode()} className={LINK}>
              Send a new code
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setStep({ kind: 'phone' });
                setError(null);
                setNotice(null);
              }}
              className={LINK}
            >
              Use a different number
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
