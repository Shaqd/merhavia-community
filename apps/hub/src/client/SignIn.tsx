import { useState, type FormEvent } from 'react';
import { api, type Result, type User } from './api';

// Sign-in in two steps: phone number, then the 6-digit code sent by email (docs/DESIGN.md §5).

const MESSAGES: Record<string, string> = {
  'invalid-phone': "That doesn't look like a phone number.",
  'unknown-phone': "This number isn't registered. Ask an admin to invite you.",
  'not-active': "This account isn't active. If you were invited, open your invite link.",
  'too-many-codes': 'Too many codes were sent to this number. Try again in an hour.',
  'daily-limit': 'Too many codes were sent today. Try again tomorrow, or ask an admin for a sign-in link.',
  'email-unavailable': "Email isn't working right now. Ask an admin for a sign-in link.",
  'invalid-code': 'Enter the 6 digits from the email.',
  'no-code': 'This code has expired or was already used. Send a new one.',
  'too-many-attempts': 'Too many wrong tries. Send a new code.',
  network: "Can't reach the server. Check your connection and try again.",
};

function messageFor(result: Extract<Result<unknown>, { ok: false }>): string {
  if (result.error === 'wrong-code') {
    const left = result.attemptsLeft ?? 0;
    return `That code is wrong. ${left} ${left === 1 ? 'try' : 'tries'} left.`;
  }
  return MESSAGES[result.error] ?? 'Something went wrong. Try again.';
}

type Step = { kind: 'phone' } | { kind: 'code'; maskedEmail: string };

export function SignIn({ onSignedIn }: { onSignedIn: (user: User) => void }) {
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
    if (!result.ok) return setError(messageFor(result));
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
    if (!result.ok) return setError(messageFor(result));
    onSignedIn(result.data.user);
  }

  return (
    <section className="mx-auto mt-6 max-w-sm rounded-lg border border-stone-200 bg-white p-5">
      <h2 className="text-xl font-semibold">Sign in</h2>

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
              className="rounded border border-stone-300 px-3 py-2 text-base font-normal"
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
          <label className="flex flex-col gap-1 text-sm font-medium">
            Code
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={6}
              pattern="[0-9]{6}"
              dir="ltr"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              className="rounded border border-stone-300 px-3 py-2 text-base font-normal tracking-widest"
            />
          </label>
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

function ErrorText({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="text-sm text-red-700">
      {text}
    </p>
  ) : null;
}

const PRIMARY = 'rounded bg-stone-900 px-4 py-2 font-medium text-white disabled:opacity-60';
const LINK = 'text-stone-700 underline disabled:opacity-60';
