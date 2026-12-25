// Turns whatever went wrong into a message the owner can act on (SCN-ERRORS): a code here, its Czech and
// Slovak text in i18n ("errors.code.…"). The technical text, usually Google's in English, goes along
// as `details`.

export const ERROR_CODES = [
  "popupClosed",
  "popupBlocked",
  "signInDenied",
  "scopeNotGranted",
  "signInFailed",
  "accessDenied",
  "notFound",
  "quota",
  "googleDown",
  "offline",
  "unsureWrite",
  "pickerFailed",
  "unexpected",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

// An error whose cause is known where it is thrown.
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    technical: string,
  ) {
    super(technical);
  }
}

// A rejected call of the Sheets API. `write`: the request was to change something.
export class SheetsApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly write = false,
  ) {
    super(message);
  }
}

export function errorCode(e: unknown): ErrorCode {
  if (e instanceof AppError) return e.code;
  if (!(e instanceof SheetsApiError)) return "unexpected";
  if (e.status === 403) return "accessDenied";
  if (e.status === 404) return "notFound";
  if (e.status === 429) return "quota";
  // Google may have written the change before it failed.
  if (e.status >= 500) return e.write ? "unsureWrite" : "googleDown";
  return "unexpected";
}

// An error to show: a message key, and the technical text if it says more.
export type ShownError = { key: string; params?: Record<string, string>; details?: string };

export function describeError(e: unknown): ShownError {
  const details = e instanceof Error ? e.message : String(e);
  return { key: `errors.code.${errorCode(e)}`, ...(details ? { details } : {}) };
}

// What Google's sign-in reported, in a popup or in the address after a redirect.
export function signInError(error: string, description = error): AppError {
  const codes: Record<string, ErrorCode> = { popup_closed: "popupClosed", popup_failed_to_open: "popupBlocked", access_denied: "signInDenied" };
  return new AppError(codes[error] ?? "signInFailed", description);
}
