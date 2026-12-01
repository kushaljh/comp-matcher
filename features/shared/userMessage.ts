// The one gate between an error and the screen.
//
// Screens used to show `err.message` as-is, so dancers saw whatever the
// browser, supabase-js or Postgres happened to say: "Failed to fetch",
// "TypeError: …", "{}", "duplicate key value violates unique constraint …",
// a gateway's "error code: 502". readableMessage() decides, in one place,
// whether a message was written for people:
//
//   - readable  -> shown inline next to what failed (our own RPC and trigger
//                  sentences, readable auth errors, "We couldn't read that
//                  photo…")
//   - otherwise -> null, and features/shared/ErrorModal.tsx shows the
//                  "Something went wrong" modal instead
//
// Database errors are ALLOW-LISTED, not filtered. supabase-js hands back a
// plain object built from the response body ({message, details, hint, code},
// or just {message: <raw body>} for a non-JSON gateway page) and does not
// carry the HTTP status, so a 5xx can't be recognised by status. Instead a
// database error is readable only if its SQLSTATE `code` is one our own
// migrations raise with (OUR_SQLSTATES) AND its text isn't technical —
// Postgres reuses some of those codes for its own errors ("… violates check
// constraint …", "… row-level security policy …"), which TECHNICAL catches.
//
// When adding a `raise exception` meant for users: write it as a sentence a
// dancer can act on, and raise it with one of OUR_SQLSTATES (the default,
// P0001, counts). Anything else from the database becomes the modal.

export const CANT_REACH_SERVER = "Couldn't reach Dance Matchr. Check your connection and try again.";

/**
 * True for a request that never got a response: offline, DNS, a blocked
 * request. Matched on the message, not the type: supabase-js catches the
 * browser's TypeError and re-wraps it (StorageUnknownError, PostgrestError
 * whose message is "TypeError: Failed to fetch"), so `instanceof TypeError`
 * misses most real cases.
 */
export function isNetworkFailure(err: unknown): boolean {
  const message = messageOf(err);
  return /failed to fetch|network ?request failed|networkerror|load failed|err_internet_disconnected/i.test(
    message
  );
}

// Phrases that only ever come from code: the browser, the JS runtime,
// PostgREST, Postgres, or an HTTP layer. Never meant for a dancer.
const TECHNICAL = new RegExp(
  [
    '^[\\[{]', // serialized JSON, e.g. "{}"
    '\\b(Type|Reference|Syntax|Range)Error\\b',
    'undefined is not|is not a function|cannot read propert',
    'SQLSTATE|violates|duplicate key|permission denied|does not exist',
    'invalid input syntax|null value in column|syntax error',
    '\\bJWT\\b|\\bPGRST\\d*|schema cache|database error|unexpected_failure',
    'internal server error|bad gateway|service unavailable|gateway timeout',
    'status code|^\\d{3}\\b',
    '^not (authorized|authenticated)$',
    '^error code|statement timeout|canceling statement|upstream|connect error|reset before headers',
    '<html|<!doctype|timed out|could not fetch that page',
  ].join('|'),
  'i'
);


function messageOf(err: unknown): string {
  if (typeof err === 'string') return err;
  const message = (err as { message?: unknown } | null | undefined)?.message;
  return typeof message === 'string' ? message : '';
}

/**
 * The message, if it was written for people; otherwise null. Null for no
 * response at all, any 5xx (a server error never carries a message meant
 * for people — auth-js even reports it as "{}"), and anything technical,
 * empty or JSON-shaped. Screens show a non-null result inline next to what
 * failed; null means "something went wrong", which is the modal's job
 * (features/shared/ErrorModal.tsx).
 */
export function readableMessage(err: unknown): string | null {
  if (!err || isNetworkFailure(err)) return null;
  const status = (err as { status?: unknown }).status;
  if (typeof status === 'number' && status >= 500) return null;
  // A database error: a plain object, not an Error instance (supabase-js
  // builds these from the response body). Readable only if raised by us.
  if (typeof err === 'object' && !(err instanceof Error)) {
    const code = (err as { code?: unknown }).code;
    if (typeof code !== 'string' || !OUR_SQLSTATES.has(code)) return null;
  }
  const message = messageOf(err).trim();
  if (!message || TECHNICAL.test(message)) return null;
  return message;
}

/**
 * The SQLSTATEs our migrations raise user-facing sentences with: P0001 (plain
 * `raise exception`), P0002 no_data_found, 22023 invalid_parameter_value,
 * 23514 check_violation, 28000 invalid_authorization_specification,
 * 42501 insufficient_privilege.
 */
const OUR_SQLSTATES = new Set(['P0001', 'P0002', '22023', '23514', '28000', '42501']);
