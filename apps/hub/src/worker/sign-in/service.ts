import { hashToken, isoSeconds, newSessionToken, SESSION_MAX_AGE_SECONDS } from '@merhavia/auth';
import type { Mailer } from '../mail';
import { maskEmail, normalizePhone } from '../phone';
import { codeHash, randomCode, sameHash } from './codes';
import * as repo from './repository';

// Sign-in is phone number → 6-digit code by email (docs/DESIGN.md §5).

export const CODE_TTL_MINUTES = 10;
export const MAX_ATTEMPTS_PER_CODE = 5;
export const MAX_CODES_PER_PERSON_PER_HOUR = 5;
/** All codes sent in 24 hours, for everyone together: below Resend's free 100 emails a day. */
export const MAX_CODES_PER_DAY = 90;

export type SignInContext = { db: D1Database; mailer: Mailer; secret: string; now: Date };

export type RequestCodeResult =
  | { ok: true; maskedEmail: string }
  | { ok: false; error: 'invalid-phone' | 'unknown-phone' | 'not-active' | 'too-many-codes' | 'daily-limit' };

export type VerifyCodeResult =
  | { ok: true; sessionToken: string }
  | { ok: false; error: 'invalid-code' | 'no-code' | 'too-many-attempts' }
  | { ok: false; error: 'wrong-code'; attemptsLeft: number };

/** Sends a sign-in code to the email of the active person with this phone number. */
export async function requestSignInCode(ctx: SignInContext, phoneInput: string): Promise<RequestCodeResult> {
  const phone = normalizePhone(phoneInput);
  if (phone === null) return { ok: false, error: 'invalid-phone' };

  const user = await repo.findUserByPhone(ctx.db, phone);
  if (user === null) return { ok: false, error: 'unknown-phone' };
  // Invited people have no confirmed email yet: they sign in through their invite link.
  if (user.status !== 'active' || user.email === null) return { ok: false, error: 'not-active' };

  const hourAgo = isoSeconds(minutesFrom(ctx.now, -60));
  if ((await repo.countCodesSince(ctx.db, hourAgo, user.id)) >= MAX_CODES_PER_PERSON_PER_HOUR) {
    return { ok: false, error: 'too-many-codes' };
  }
  const dayAgo = isoSeconds(minutesFrom(ctx.now, -24 * 60));
  if ((await repo.countCodesSince(ctx.db, dayAgo)) >= MAX_CODES_PER_DAY) {
    return { ok: false, error: 'daily-limit' };
  }

  const code = randomCode();
  const codeId = await repo.insertCode(ctx.db, {
    userId: user.id,
    purpose: 'sign_in',
    email: user.email,
    codeHash: await codeHash(ctx.secret, user.id, 'sign_in', code),
    createdAt: isoSeconds(ctx.now),
    expiresAt: isoSeconds(minutesFrom(ctx.now, CODE_TTL_MINUTES)),
  });
  try {
    await ctx.mailer.send({
      to: user.email,
      subject: `Your sign-in code: ${code}`,
      text: `Your Merhavia Community sign-in code is ${code}.\n\nIt expires in ${CODE_TTL_MINUTES} minutes. If you didn't ask for it, ignore this email.`,
    });
  } catch (error) {
    // Nobody received this code, so it must never sign anyone in. It still counts towards the limits.
    await repo.markCodeUsed(ctx.db, codeId, isoSeconds(ctx.now));
    throw error;
  }
  return { ok: true, maskedEmail: maskEmail(user.email) };
}

/** Checks a typed code. On success, opens a session and returns its token for the cookie. */
export async function verifySignInCode(ctx: SignInContext, phoneInput: string, codeInput: string): Promise<VerifyCodeResult> {
  const code = codeInput.replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) return { ok: false, error: 'invalid-code' };

  const phone = normalizePhone(phoneInput);
  const user = phone === null ? null : await repo.findUserByPhone(ctx.db, phone);
  if (user === null || user.status !== 'active' || user.email === null) return { ok: false, error: 'no-code' };

  const row = await repo.latestCode(ctx.db, user.id, 'sign_in');
  if (row === null || row.usedAt !== null || row.expiresAt <= isoSeconds(ctx.now)) {
    return { ok: false, error: 'no-code' };
  }

  // Count the guess before checking it, so the limit holds even for guesses sent in parallel.
  const attempts = await repo.recordAttempt(ctx.db, row.id, MAX_ATTEMPTS_PER_CODE);
  if (attempts === null) return { ok: false, error: 'too-many-attempts' };

  if (!sameHash(await codeHash(ctx.secret, user.id, 'sign_in', code), row.codeHash)) {
    const attemptsLeft = MAX_ATTEMPTS_PER_CODE - attempts;
    return attemptsLeft > 0 ? { ok: false, error: 'wrong-code', attemptsLeft } : { ok: false, error: 'too-many-attempts' };
  }
  if (!(await repo.markCodeUsed(ctx.db, row.id, isoSeconds(ctx.now)))) return { ok: false, error: 'no-code' };

  const sessionToken = newSessionToken();
  await repo.insertSession(ctx.db, {
    tokenHash: await hashToken(sessionToken),
    userId: user.id,
    createdAt: isoSeconds(ctx.now),
    expiresAt: isoSeconds(new Date(ctx.now.getTime() + SESSION_MAX_AGE_SECONDS * 1000)),
  });
  return { ok: true, sessionToken };
}

export async function signOut(db: D1Database, sessionToken: string): Promise<void> {
  await repo.deleteSession(db, await hashToken(sessionToken));
}

function minutesFrom(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}
