import { CARD, ErrorText, INPUT, LINK, PRIMARY, type Result } from '@merhavia/ui';
import { useEffect, useState, type FormEvent } from 'react';
import { api, type User } from './api';
import { CodeField, errorMessage } from './ui';

// The page a one-time link opens: /link#<token>. The token sits in the URL fragment, which browsers
// never send to the server, so it stays out of logs; this page posts it to the API instead.
//   Invite:       enter email → code by email → signed in.
//   Sign-in link: one button → signed in.

type Step =
  | { kind: 'checking' }
  | { kind: 'invalid' }
  | { kind: 'error' }
  | { kind: 'sign-in'; displayName: string }
  | { kind: 'email'; displayName: string }
  | { kind: 'code'; displayName: string; email: string };

export function LinkPage({ token, onSignedIn }: { token: string; onSignedIn: (user: User) => void }) {
  const [step, setStep] = useState<Step>({ kind: 'checking' });
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.checkLink(token).then((result) => {
      if (result.ok) {
        const { purpose, displayName } = result.data;
        setStep(purpose === 'invite' ? { kind: 'email', displayName } : { kind: 'sign-in', displayName });
      } else {
        setStep({ kind: result.error === 'link-invalid' ? 'invalid' : 'error' });
      }
    });
  }, [token]);

  /** Runs an API call with the busy flag and error handling; on success hands the data on. */
  async function run<T>(request: Promise<Result<T>>, then: (data: T) => void) {
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await request;
    setBusy(false);
    if (result.ok) return then(result.data);
    if (result.error === 'link-invalid') return setStep({ kind: 'invalid' });
    setError(errorMessage(result));
  }

  function sendCode(event?: FormEvent) {
    event?.preventDefault();
    if (step.kind !== 'email' && step.kind !== 'code') return;
    const { displayName } = step;
    const resend = step.kind === 'code';
    run(api.sendInviteCode(token, email), (data) => {
      if (resend) setNotice('A new code is on its way.');
      setCode('');
      setStep({ kind: 'code', displayName, email: data.email });
    });
  }

  function accept(event: FormEvent) {
    event.preventDefault();
    run(api.acceptInvite(token, code), (data) => onSignedIn(data.user));
  }

  function signIn() {
    run(api.useSignInLink(token), (data) => onSignedIn(data.user));
  }

  return (
    <section className={CARD}>
      {step.kind === 'checking' && <p className="text-sm text-stone-500">Checking your link…</p>}

      {step.kind === 'invalid' && (
        <>
          <h2 className="text-xl font-semibold">This link doesn't work</h2>
          <p className="mt-2 text-sm text-stone-700">{errorMessage({ ok: false, error: 'link-invalid', details: {} })}</p>
        </>
      )}

      {step.kind === 'error' && (
        <p role="alert" className="text-sm text-red-700">
          Can't reach the server. Reload the page to try again.
        </p>
      )}

      {step.kind === 'sign-in' && (
        <div className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">
            Hi, <bdi>{step.displayName}</bdi>
          </h2>
          <p className="text-sm text-stone-700">This link signs you in on this device. It works once.</p>
          <ErrorText text={error} />
          <button type="button" onClick={signIn} disabled={busy} className={PRIMARY}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </div>
      )}

      {step.kind === 'email' && (
        <form onSubmit={sendCode} className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">
            Welcome, <bdi>{step.displayName}</bdi>
          </h2>
          <p className="text-sm text-stone-700">
            Enter your email address. We'll send a code to confirm it, and your sign-in codes will go there too.
          </p>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Email
            <input
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={INPUT}
            />
          </label>
          <ErrorText text={error} />
          <button type="submit" disabled={busy} className={PRIMARY}>
            {busy ? 'Sending…' : 'Send code'}
          </button>
        </form>
      )}

      {step.kind === 'code' && (
        <form onSubmit={accept} className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">Check your email</h2>
          <p className="text-sm text-stone-700">
            We sent a 6-digit code to <bdi className="font-medium">{step.email}</bdi>. If you don't see it, check your
            spam folder.
          </p>
          <CodeField value={code} onChange={setCode} />
          <ErrorText text={error} />
          {notice && <p className="text-sm text-green-700">{notice}</p>}
          <button type="submit" disabled={busy} className={PRIMARY}>
            {busy ? 'Checking…' : 'Confirm'}
          </button>
          <div className="flex justify-between text-sm">
            <button type="button" disabled={busy} onClick={() => sendCode()} className={LINK}>
              Send a new code
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setStep({ kind: 'email', displayName: step.displayName });
                setError(null);
                setNotice(null);
              }}
              className={LINK}
            >
              Use a different email
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
