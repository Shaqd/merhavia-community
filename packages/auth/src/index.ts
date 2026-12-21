// Session check and cookie helpers shared by every app (docs/DESIGN.md §5 and §9).
export {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  cookieDomainFor,
  expiredSessionCookie,
  readCookie,
  sessionCookie,
} from './cookies';
export { APPS, appAt, appUrl, isAppId, type AppId } from './apps';
export { getSignedInUser, roleIn, type Membership, type ReadOnlyDatabase, type Role, type SignedInUser } from './session';
export { isoSeconds } from './time';
export { hashToken, isSessionToken, newSessionToken, toHex } from './tokens';
