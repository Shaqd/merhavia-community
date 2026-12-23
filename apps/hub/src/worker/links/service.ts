import { hashToken, isoSeconds, isSessionToken, newSessionToken } from '@merhavia/auth';
import { normalizeEmail } from '../email-address';
import { checkCode, cleanCode, openSession, sendCode, type CheckCodeResult, type SendCodeError, type SignInContext } from '../sign-in/service';
import * as repo from './repository';
import type { LinkPurpose } from './repository';

// One-time links an admin sends on WhatsApp (docs/DESIGN.md §5):
//   invite:  for an invited person. They enter their email, confirm it with a code, and are signed in.
//   sign_in: for an active person when email fails. Opening it signs them in once.
// The token travels in the URL fragment (/link#<token>), so it never reaches server logs; the page
// posts it here. Only the newest link of each purpose for a person counts.

export const INVITE_TTL_DAYS = 7;
export const SIGN_IN_LINK_TTL_HOURS = 24;

export type NewLink = { purpose: LinkPurpose; token: string; expiresAt: string };

type LinkError = { ok: false; error: 'link-invalid' };

export type CheckLinkResult = { ok: true; purpose: LinkPurpose; displayName: string } | LinkError;
export type InviteCodeResult = { ok: true; email: string } | LinkError | { ok: false; error: 'invalid-email' | SendCodeError };
export type SignedInResult = { ok: true; sessionToken: string } | LinkError;
export type AcceptInviteResult = SignedInResult | { ok: false; error: 'invalid-code' } | Extract<CheckCodeResult, { ok: false }>;

/**
 * Makes a new link for a person, which replaces any older one of the same purpose. Links use the
 * same 256-bit random tokens as sessions, and only the token's SHA-256 is stored.
 */
export async function createLink(
  db: D1Database,
  link: { userId: number; purpose: LinkPurpose; createdBy: number | null; now: Date },
): Promise<NewLink> {
  const token = newSessionToken();
  const lifetimeMs = link.purpose === 'invite' ? INVITE_TTL_DAYS * 24 * 3_600_000 : SIGN_IN_LINK_TTL_HOURS * 3_600_000;
  const expiresAt = isoSeconds(new Date(link.now.getTime() + lifetimeMs));
  await repo.insertLink(db, {
    userId: link.userId,
    purpose: link.purpose,
    tokenHash: await hashToken(token),
    createdBy: link.createdBy,
    createdAt: isoSeconds(link.now),
    expiresAt,
  });
  return { purpose: link.purpose, token, expiresAt };
}

/** Who a link is for, so the page can greet them, if it can still be used. */
export async function checkLink(db: D1Database, token: string, now: Date): Promise<CheckLinkResult> {
  const link = await usableLink(db, token, now);
  return link === null ? { ok: false, error: 'link-invalid' } : { ok: true, purpose: link.purpose, displayName: link.displayName };
}

/** Invite step 1: the invited person typed their email. A confirmation code goes there. */
export async function sendInviteCode(ctx: SignInContext, token: string, emailInput: string): Promise<InviteCodeResult> {
  const link = await usableLink(ctx.db, token, ctx.now, 'invite');
  if (link === null) return { ok: false, error: 'link-invalid' };
  const email = normalizeEmail(emailInput);
  if (email === null) return { ok: false, error: 'invalid-email' };

  const error = await sendCode(ctx, link.userId, 'confirm_email', email);
  return error === null ? { ok: true, email } : { ok: false, error };
}

/**
 * Invite step 2: the code proves the email is theirs. The address the code was sent to becomes
 * the person's email, they become active, and this device is signed in.
 */
export async function acceptInvite(ctx: SignInContext, token: string, codeInput: string): Promise<AcceptInviteResult> {
  const link = await usableLink(ctx.db, token, ctx.now, 'invite');
  if (link === null) return { ok: false, error: 'link-invalid' };
  const code = cleanCode(codeInput);
  if (code === null) return { ok: false, error: 'invalid-code' };

  const result = await checkCode(ctx, link.userId, 'confirm_email', code);
  if (!result.ok) return result;
  if (!(await repo.markLinkUsed(ctx.db, link.id, isoSeconds(ctx.now)))) return { ok: false, error: 'link-invalid' };
  if (!(await repo.activateInvitedUser(ctx.db, link.userId, result.email))) return { ok: false, error: 'link-invalid' };
  return { ok: true, sessionToken: await openSession(ctx.db, link.userId, ctx.now) };
}

/** Signs in with a one-time sign-in link. Needs no email and no AUTH_SECRET. */
export async function useSignInLink(db: D1Database, token: string, now: Date): Promise<SignedInResult> {
  const link = await usableLink(db, token, now, 'sign_in');
  if (link === null || !(await repo.markLinkUsed(db, link.id, isoSeconds(now)))) return { ok: false, error: 'link-invalid' };
  return { ok: true, sessionToken: await openSession(db, link.userId, now) };
}

/**
 * The link with this token, if it is the person's newest of its purpose, unused and unexpired, and
 * still fits the person: an invite while they are invited, a sign-in link while they are active.
 */
async function usableLink(db: D1Database, token: string, now: Date, purpose?: LinkPurpose) {
  if (!isSessionToken(token)) return null;
  const link = await repo.findLink(db, await hashToken(token));
  if (link === null || (purpose !== undefined && link.purpose !== purpose)) return null;
  if (link.isNewest !== 1 || link.usedAt !== null || link.expiresAt <= isoSeconds(now)) return null;
  const fits = link.purpose === 'invite' ? link.status === 'invited' : link.status === 'active' && link.email !== null;
  return fits ? link : null;
}
