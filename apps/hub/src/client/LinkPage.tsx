import {
  commonTexts,
  ErrorText,
  Field,
  INPUT,
  LINK,
  Loading,
  LoadStatus,
  Page,
  PANEL,
  PRIMARY,
  SMALL_BUTTON,
  SuccessText,
  useLoaded,
  type Failure,
  type Result,
} from '@merhavia/ui';
import { useState, type FormEvent } from 'react';
import { texts } from '../shared/texts';
import { api, type User } from './api';
import type { AppPage } from './next';
import { CodeField, errorMessage, fieldErrors } from './ui';

// The page a one-time link opens: /link#<token>. The token sits in the URL fragment, which browsers
// never send to the server, so it stays out of logs; this page posts it to the API instead.
//   Invite:       enter email → code by email → signed in.
//   Sign-in link: one button → signed in.

type Step = { kind: 'invalid' } | { kind: 'sign-in' } | { kind: 'email' } | { kind: 'code'; email: string };

type LinkPageProps = {
  token: string;
  /** Where the link leads once it is used. The app goes there after onSignedIn. */
  next: AppPage | null;
  onSignedIn: (user: User) => void;
};

export function LinkPage({ token, next, onSignedIn }: LinkPageProps) {
  const link = useLoaded(() => api.checkLink(token));
  // Where the person got to since the link was checked.
  const [laterStep, setStep] = useState<Step | null>(null);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [failure, setFailure] = useState<Failure | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Runs an API call with the busy flag and error handling; on success hands the data on. */
  async function run<T>(request: Promise<Result<T>>, then: (data: T) => void) {
    setBusy(true);
    setFailure(null);
    setNotice(null);
    const result = await request;
    setBusy(false);
    if (result.ok) return then(result.data);
    if (result.error === 'link-invalid') return setStep({ kind: 'invalid' });
    setFailure(result);
  }

  function sendCode(event?: FormEvent) {
    event?.preventDefault();
    const resend = laterStep?.kind === 'code';
    run(api.sendInviteCode(token, email), (data) => {
      if (resend) setNotice(texts.code.newSent);
      setCode('');
      setStep({ kind: 'code', email: data.email });
    });
  }

  function accept(event: FormEvent) {
    event.preventDefault();
    run(api.acceptInvite(token, code), (data) => onSignedIn(data.user));
  }

  function signIn() {
    run(api.useSignInLink(token), (data) => onSignedIn(data.user));
  }

  if (laterStep?.kind === 'invalid' || link.failure?.error === 'link-invalid') {
    return (
      <Page title={texts.link.invalidTitle}>
        <div className={`${PANEL} flex flex-col items-start gap-1 p-4`}>
          <p>{texts.errors['link-invalid']}</p>
          {/* People open the same message again after they have joined. */}
          {next && (
            <a href={next.path} className={`${LINK} inline-flex min-h-11 items-center`}>
              {texts.link.alreadyJoined(commonTexts.apps[next.app])}
            </a>
          )}
        </div>
      </Page>
    );
  }

  if (link.data === null) {
    return (
      <Page title={null}>
        {link.failure ? <LoadStatus loaded={link} message={errorMessage} /> : <Loading text={texts.link.checking} />}
      </Page>
    );
  }

  const { purpose, displayName } = link.data;
  const firstStep: Step = purpose === 'invite' ? { kind: 'email' } : { kind: 'sign-in' };
  const step = laterStep ?? firstStep;

  if (step.kind === 'sign-in') {
    return (
      <Page title={texts.link.hi(displayName)}>
        <div className={`${PANEL} flex flex-col gap-3 p-4`}>
          <p>{texts.link.signsIn}</p>
          <ErrorText text={failure && errorMessage(failure)} />
          <button type="button" onClick={signIn} disabled={busy} className={PRIMARY}>
            {busy ? texts.link.signingIn : texts.link.signIn}
          </button>
        </div>
      </Page>
    );
  }

  const errors = fieldErrors(failure, [step.kind]);

  if (step.kind === 'email') {
    return (
      <Page title={texts.link.welcome(displayName)}>
        <form onSubmit={sendCode} className={`${PANEL} flex flex-col gap-3 p-4`}>
          <p>{texts.link.enterEmail}</p>
          <Field label={texts.link.email} error={errors.on('email')}>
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
          </Field>
          <ErrorText text={errors.rest} />
          <button type="submit" disabled={busy} className={PRIMARY}>
            {busy ? texts.code.sending : texts.code.send}
          </button>
        </form>
      </Page>
    );
  }

  return (
    <Page title={texts.link.checkEmail}>
      <form onSubmit={accept} className={`${PANEL} flex flex-col gap-3 p-4`}>
        <p>{texts.code.sentTo(step.email)}</p>
        <CodeField value={code} error={errors.on('code')} onChange={setCode} />
        <ErrorText text={errors.rest} />
        <SuccessText text={notice} />
        <button type="submit" disabled={busy} className={PRIMARY}>
          {busy ? texts.code.checking : texts.link.confirm}
        </button>
        <div className="flex flex-wrap justify-between gap-2">
          <button type="button" disabled={busy} onClick={() => sendCode()} className={SMALL_BUTTON}>
            {texts.code.sendNew}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setStep({ kind: 'email' });
              setFailure(null);
              setNotice(null);
            }}
            className={SMALL_BUTTON}
          >
            {texts.link.differentEmail}
          </button>
        </div>
      </form>
    </Page>
  );
}
