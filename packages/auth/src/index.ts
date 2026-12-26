// Session check and cookie helpers shared by every app (docs/DESIGN.md §5 and §9).
export {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  expiredSessionCookie,
  readCookie,
  sessionCookie,
} from './cookies';
export { APPS, isAppId, type AppId } from './apps';
export { MAX_NAME_LENGTH, normalizeName } from './name';
export { normalizePhone } from './phone';
export { idParam, isJsonRequest, isRecord, readJsonBody } from './request';
export {
  getSignedInUser,
  isSystemAdmin,
  roleIn,
  type Membership,
  type ReadOnlyDatabase,
  type Role,
  type SignedInUser,
} from './session';
export { israelDay, israelMoment, isoSeconds } from './time';
export { hashToken, isSessionToken, newSessionToken, toHex } from './tokens';
