// Sending email. Local development prints messages to the terminal; the deployed Worker has no
// email service until Resend is set up (needs the domain), so sending fails with a clear error.

export type Email = { to: string; subject: string; text: string };
export type Mailer = { send(email: Email): Promise<void> };

/** Raised when no email service is available. Answered with 503. */
export class MailUnavailableError extends Error {}

/** Prints each email to the dev server's terminal. Never used by the deployed Worker. */
export const consoleMailer: Mailer = {
  async send({ to, subject, text }) {
    console.log(`\n[dev email] to ${to}\nSubject: ${subject}\n\n${text}\n`);
  },
};

export const unavailableMailer: Mailer = {
  async send() {
    throw new MailUnavailableError('No email service is set up yet');
  },
};

export function mailerFor(): Mailer {
  return import.meta.env.DEV ? consoleMailer : unavailableMailer;
}
