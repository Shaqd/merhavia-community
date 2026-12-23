import { hashToken, isoSeconds, newSessionToken, normalizePhone, SESSION_MAX_AGE_SECONDS } from '@merhavia/auth';
import { maskEmail } from '../email-address';
import type { Mailer } from '../mail';
import { codeHash, randomCode, sameHash } from './codes';
import * as repo from './repository';
import type { CodePurpose } from './repository';

// Sign-in is phone number → 6-digit code by email (docs/DESIGN.md §5). The same codes confirm an
// invited person's email (links/service.ts), with purpose 'confirm_email'.

export const CODE_TTL_MINUTES = 10;
export const MAX_ATTEMPTS_PER_CODE = 5;
export const MAX_CODES_PER_PERSON_PER_HOUR = 5;
/** All codes sent in 24 hours, for everyone together: below Resend's free 100 emails a day. */
export const MAX_CODES_PER_DAY = 90;

export type SignInContext = { db: D1Database; mailer: Mailer; secret: string; now: Date };

export type SendCodeError = 'too-many-codes' | 'daily-limit';

export type CheckCodeResult =
  | { ok: true; email: string }
  | { ok: false; error: 'no-code' | 'too-many-attempts' }
  | { ok: false; error: 'wrong-code'; attemptsLeft: number };

export type RequestCodeResult =
  | { ok: true; maskedEmail: string }
  | { ok: false; error: 'invalid-phone' | 'unknown-phone' | 'not-active' | SendCodeError };

export type VerifyCodeResult =
  | { ok: true; sessionToken: string }
  | { ok: false; error: 'invalid-code' }
  | Extract<CheckCodeResult, { ok: false }>;

/** Sends a sign-in code to the email of the active person with this phone number. */
export async function requestSignInCode(ctx: SignInContext, phoneInput: string): Promise<RequestCodeResult> {
  const phone = normalizePhone(phoneInput);
  if (phone === null) return { ok: false, error: 'invalid-phone' };

  const user = await repo.findUserByPhone(ctx.db, phone);
  if (user === null) return { ok: false, error: 'unknown-phone' };
  // Invited people have no confirmed email yet: they sign in through their invite link.
  if (user.status !== 'active' || user.email === null) return { ok: false, error: 'not-active' };

  const error = await sendCode(ctx, user.id, 'sign_in', user.email);
  return error === null ? { ok: true, maskedEmail: maskEmail(user.email) } : { ok: false, error };
}

/** Checks a typed sign-in code. On success, opens a session and returns its token for the cookie. */
export async function verifySignInCode(ctx: SignInContext, phoneInput: string, codeInput: string): Promise<VerifyCodeResult> {
  const code = cleanCode(codeInput);
  if (code === null) return { ok: false, error: 'invalid-code' };

  const phone = normalizePhone(phoneInput);
  const user = phone === null ? null : await repo.findUserByPhone(ctx.db, phone);
  if (user === null || user.status !== 'active' || user.email === null) return { ok: false, error: 'no-code' };

  const result = await checkCode(ctx, user.id, 'sign_in', code);
  if (!result.ok) return result;
  return { ok: true, sessionToken: await openSession(ctx.db, user.id, ctx.now) };
}

export async function signOut(db: D1Database, sessionToken: string): Promise<void> {
  await repo.deleteSession(db, await hashToken(sessionToken));
}

/** The six digits of a typed code, spaces removed, or null if it isn't six digits. */
export function cleanCode(input: string): string | null {
  const code = input.replace(/\s/g, '');
  return /^\d{6}$/.test(code) ? code : null;
}

/**
 * Emails a new code for `purpose` to `email`, unless a limit stops it: returns null when sent, or
 * the limit. The code is stored only as an HMAC.
 */
export async function sendCode(
  ctx: SignInContext,
  userId: number,
  purpose: CodePurpose,
  email: string,
): Promise<SendCodeError | null> {
  const hourAgo = isoSeconds(minutesFrom(ctx.now, -60));
  if ((await repo.countCodesSince(ctx.db, hourAgo, userId)) >= MAX_CODES_PER_PERSON_PER_HOUR) return 'too-many-codes';
  const dayAgo = isoSeconds(minutesFrom(ctx.now, -24 * 60));
  if ((await repo.countCodesSince(ctx.db, dayAgo)) >= MAX_CODES_PER_DAY) return 'daily-limit';

  const code = randomCode();
  const codeId = await repo.insertCode(ctx.db, {
    userId,
    purpose,
    email,
    codeHash: await codeHash(ctx.secret, userId, purpose, code),
    createdAt: isoSeconds(ctx.now),
    expiresAt: isoSeconds(minutesFrom(ctx.now, CODE_TTL_MINUTES)),
  });
  try {
    await ctx.mailer.send({ to: email, ...codeEmail(purpose, code) });
  } catch (error) {
    // Nobody received this code, so it must never be accepted. It still counts towards the limits.
    await repo.markCodeUsed(ctx.db, codeId, isoSeconds(ctx.now));
    throw error;
  }
  return null;
}

/**
 * Checks a code (from cleanCode) against the person's newest code for `purpose`, and uses it up if
 * it matches. On success returns the address the code was sent to.
 */
export async function checkCode(
  ctx: SignInContext,
  userId: number,
  purpose: CodePurpose,
  code: string,
): Promise<CheckCodeResult> {
  const row = await repo.latestCode(ctx.db, userId, purpose);
  if (row === null || row.usedAt !== null || row.expiresAt <= isoSeconds(ctx.now)) {
    return { ok: false, error: 'no-code' };
  }

  // Count the guess before checking it, so the limit holds even for guesses sent in parallel.
  const attempts = await repo.recordAttempt(ctx.db, row.id, MAX_ATTEMPTS_PER_CODE);
  if (attempts === null) return { ok: false, error: 'too-many-attempts' };

  if (!sameHash(await codeHash(ctx.secret, userId, purpose, code), row.codeHash)) {
    const attemptsLeft = MAX_ATTEMPTS_PER_CODE - attempts;
    return attemptsLeft > 0 ? { ok: false, error: 'wrong-code', attemptsLeft } : { ok: false, error: 'too-many-attempts' };
  }
  if (!(await repo.markCodeUsed(ctx.db, row.id, isoSeconds(ctx.now)))) return { ok: false, error: 'no-code' };
  return { ok: true, email: row.email };
}

/** Signs this person in on a new device: stores the session and returns its token for the cookie. */
export async function openSession(db: D1Database, userId: number, now: Date): Promise<string> {
  const sessionToken = newSessionToken();
  await repo.insertSession(db, {
    tokenHash: await hashToken(sessionToken),
    userId,
    createdAt: isoSeconds(now),
    expiresAt: isoSeconds(new Date(now.getTime() + SESSION_MAX_AGE_SECONDS * 1000)),
  });
  return sessionToken;
}

function codeEmail(purpose: CodePurpose, code: string): { subject: string; text: string } {
  const footer = `It expires in ${CODE_TTL_MINUTES} minutes. If you didn't ask for it, ignore this email.`;
  return purpose === 'sign_in'
    ? {
        subject: `Your sign-in code: ${code}`,
        text: `Your Merhavia Community sign-in code is ${code}.\n\n${footer}`,
      }
    : {
        subject: `Your code to confirm your email: ${code}`,
        text: `Your Merhavia Community code is ${code}. Enter it to confirm this email address; your sign-in codes will come here.\n\n${footer}`,
      };
}

function minutesFrom(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}
