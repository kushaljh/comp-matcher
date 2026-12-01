// Turns a Supabase auth error into something a dancer can act on.
//
// Every auth screen used to show `error.message` as-is, and for any 5xx
// response that message is literally "{}": auth-js treats 500–599 as a
// retryable network failure and builds the message by JSON.stringify-ing the
// raw fetch Response, which has no message field of its own
// (@supabase/auth-js lib/fetch.js, handleError). Dancers saw a red "{}" and
// had no idea what went wrong.
//
// The common real case is sign-up with a wrong or used invite code: the
// database rejects it in the signup trigger, and the auth server reports that
// as an opaque 500 (the specific reason is only in the auth logs). So each
// screen passes a fallback that names its most likely cause.
//
// Readable 4xx messages from the auth server ("Invalid login credentials",
// the invite hook's "You need a valid invite code") are passed through.

import { CANT_REACH_SERVER, isNetworkFailure, userMessage } from '../shared/userMessage';

type AuthLikeError = { message?: string; status?: number; name?: string } | null | undefined;

export function authErrorMessage(error: AuthLikeError, fallback: string): string {
  // No response at all: offline, DNS, CORS, a blocked request.
  if (isNetworkFailure(error)) return CANT_REACH_SERVER;

  // A server error never carries a message meant for people ("{}",
  // "Database error saving new user"), so the screen's fallback is better.
  if ((error?.status ?? 0) >= 500) return fallback;

  // Everything else goes through the app-wide gate: readable messages pass,
  // technical or JSON-looking ones become the fallback.
  return userMessage(error, fallback);
}
