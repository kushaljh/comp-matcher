// The one gate between an error and the screen.
//
// Screens used to show `err.message` as-is, so dancers saw whatever the
// browser, supabase-js or Postgres happened to say: "Failed to fetch",
// "TypeError: …", "{}", "duplicate key value violates unique constraint …".
// None of that tells a person what to do. Every place that puts an error on
// screen goes through userMessage() instead:
//
//   - no response at all (offline, DNS, a blocked request)
//       -> "Couldn't reach Dance Matchr. Check your connection and try again."
//   - anything technical, empty, or JSON-shaped
//       -> the screen's fallback, "Something went wrong. Please try again."
//          unless the screen passes a more specific one
//   - messages written for people pass through: the ones our own RPCs and
//     triggers raise ("That invite code is not valid, or it has already been
//     used.", "You have used all of your invites.") and readable auth errors
//     ("Invalid login credentials").
//
// When adding a `raise exception` meant for users, write it as a sentence a
// dancer can act on; it will be shown verbatim. Anything that matches
// TECHNICAL below is hidden behind the fallback.

export const SOMETHING_WENT_WRONG = 'Something went wrong. Please try again.';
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
  ].join('|'),
  'i'
);

export function userMessage(err: unknown, fallback: string = SOMETHING_WENT_WRONG): string {
  if (isNetworkFailure(err)) return CANT_REACH_SERVER;
  const message = messageOf(err).trim();
  if (!message || TECHNICAL.test(message)) return fallback;
  return message;
}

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
  const message = messageOf(err).trim();
  if (!message || TECHNICAL.test(message)) return null;
  return message;
}
