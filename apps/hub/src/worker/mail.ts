// Sending email. The deployed Worker sends through Resend; local development prints each message
// to the terminal instead, so nothing is ever sent from a developer's machine.

export type Email = { to: string; subject: string; text: string };
export type Mailer = { send(email: Email): Promise<void> };

/**
 * Raised when an email can't be sent: no API key is set, or Resend refused it or didn't answer.
 * Answered with 503; the message goes only to the Worker's logs.
 */
export class MailUnavailableError extends Error {}

const RESEND_EMAILS = 'https://api.resend.com/emails';
const RESEND_TIMEOUT_MS = 10_000;

/** The text as a page that reads from the right: many mail apps show plain text from the left, even in Hebrew. */
function rightToLeft(text: string): string {
  const escaped = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
  const paragraphs = escaped.split('\n\n').map((paragraph) => `<p>${paragraph}</p>`);
  return `<div dir="rtl" lang="he">${paragraphs.join('')}</div>`;
}

/** Sends through Resend (https://resend.com/docs/api-reference/emails/send-email). */
export function resendMailer(apiKey: string, from: string): Mailer {
  return {
    async send({ to, subject, text }) {
      let res: Response;
      try {
        res = await fetch(RESEND_EMAILS, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${apiKey}`,
            'content-type': 'application/json',
            // Resend refuses requests without a User-Agent, and Workers don't add one.
            'user-agent': 'community-hub/1.0',
          },
          body: JSON.stringify({ from, to, subject, text, html: rightToLeft(text) }),
          signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
        });
      } catch (error) {
        throw new MailUnavailableError(`Resend didn't answer: ${String(error)}`);
      }
      if (!res.ok) {
        // Resend's errors are short JSON that names the cause, such as a domain not verified yet.
        const reason = (await res.text().catch(() => '')).slice(0, 500);
        throw new MailUnavailableError(`Resend answered ${res.status}: ${reason}`);
      }
    },
  };
}

/** Prints each email to the dev server's terminal. Never used by the deployed Worker. */
export const consoleMailer: Mailer = {
  async send({ to, subject, text }) {
    console.log(`\n[dev email] to ${to}\nSubject: ${subject}\n\n${text}\n`);
  },
};

export const unavailableMailer: Mailer = {
  async send() {
    throw new MailUnavailableError('The RESEND_API_KEY secret is not set');
  },
};

export function mailerFor(env: Env): Mailer {
  if (import.meta.env.DEV) return consoleMailer;
  return env.RESEND_API_KEY ? resendMailer(env.RESEND_API_KEY, env.MAIL_FROM) : unavailableMailer;
}
