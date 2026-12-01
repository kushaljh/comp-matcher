// Auth actions + the onboarding write flow (photo upload, profile, contacts,
// competition history) — the same operations scripts/verify-wp1.mjs exercises
// against the live DB with the anon client.

import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import type { Enums } from '../../lib/database.types';
import { supabase } from '../../lib/supabase';
import { readLocalPhotoBytes } from '../shared/photoChecks';

export type DanceRole = Enums<'dance_role'>;
export type ContactPlatform = Enums<'contact_platform'>;

// Dance Matchr is invite only, so signup always carries a code. It rides in as
// user metadata, which puts it in front of both halves of the gate:
//   * the before_user_created auth hook reads user_metadata.invite_code and
//     rejects the signup outright if it does not match an unredeemed invite —
//     that rejection is what surfaces as signUpError.message on the screen;
//   * the auth.users trigger reads the same value from raw_user_meta_data and
//     consumes the code atomically with the user insert.
// Both live in supabase/migrations/20260729120000_invite_only.sql. The key is
// always sent, empty string included: its ABSENCE is what marks a service-role
// user creation, which the hook lets through.
export function signUpWithEmail(email: string, password: string, inviteCode: string) {
  return supabase.auth.signUp({
    email,
    password,
    options: {
      data: { invite_code: inviteCode },
      // Confirmation emails redirect back to wherever the user signed up
      // (deployed site or local dev) instead of the project's Site URL.
      // The origin must be allow-listed in Supabase Auth -> URL Configuration.
      emailRedirectTo:
        Platform.OS === 'web' && typeof window !== 'undefined'
          ? window.location.origin
          : undefined,
    },
  });
}

export function signInWithEmail(email: string, password: string) {
  return supabase.auth.signInWithPassword({ email, password });
}

// Where the emailed recovery link lands. On web that is the deployed/dev origin
// plus the reset route; on native it is the app's `compmatcher://` scheme, which
// expo-linking builds for us. Both must be allow-listed in Supabase Auth ->
// URL Configuration or the link bounces to the project's Site URL instead.
function resetRedirectTo(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/reset-password`;
  }
  return Linking.createURL('/reset-password');
}

export function requestPasswordReset(email: string) {
  return supabase.auth.resetPasswordForEmail(email, { redirectTo: resetRedirectTo() });
}

/** Finishes the flow once a recovery session is attached. */
export function updatePassword(password: string) {
  return supabase.auth.updateUser({ password });
}

export function signOut() {
  return supabase.auth.signOut();
}

export type OnboardingContact = {
  platform: ContactPlatform;
  handle: string;
};

export type OnboardingHistoryRow = {
  event_name: string;
  year: number;
  contest_name: string;
  placement: string | null;
};

export type OnboardingInput = {
  userId: string;
  photoUri: string;
  displayName: string;
  values: string[];
  bio: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  contacts: OnboardingContact[];
  history: OnboardingHistoryRow[];
};

// Returns the object PATH, not a URL — the bucket is private, so photos are
// rendered through features/shared/photo.ts's signing hook.
async function uploadProfilePhoto(userId: string, uri: string): Promise<string> {
  // The picked asset is a local (native) or in-memory blob (web, see
  // keepPickedPhoto) URI. Read as an ArrayBuffer, the form Supabase documents
  // for Expo uploads; an unreadable photo becomes a PhotoReadError the
  // onboarding screen can explain, instead of "Failed to fetch".
  const bytes = await readLocalPhotoBytes(uri);
  const path = `${userId}/avatar-${Date.now()}.jpg`;

  const { error: uploadError } = await supabase.storage
    .from('profile-photos')
    .upload(path, bytes, { contentType: 'image/jpeg' });
  if (uploadError) throw uploadError;

  return path;
}

// One RPC, one transaction: the profile, contacts and history are saved
// together or not at all (supabase/migrations/20261201120000_complete_onboarding.sql).
// It used to be five separate requests, and a failure after the first left a
// profiles row behind — which AuthGate reads as "onboarded", letting the dancer
// into the app with no contacts.
//
// The photo goes to Storage first because storage writes can't join the
// transaction; if the RPC then fails, nothing in the database refers to it.
export async function submitOnboarding(input: OnboardingInput): Promise<string> {
  const photoPath = await uploadProfilePhoto(input.userId, input.photoUri);

  const { data: profileId, error } = await supabase.rpc('complete_onboarding', {
    p_display_name: input.displayName,
    p_photo_url: photoPath,
    p_contacts: input.contacts.map((c) => ({ platform: c.platform, handle: c.handle })),
    p_values: input.values,
    // Omitted rather than null: the RPC defaults each of these to null.
    p_bio: input.bio ?? undefined,
    p_city: input.city ?? undefined,
    p_state: input.state ?? undefined,
    p_country: input.country ?? undefined,
    p_history: input.history,
  });
  if (error) throw error;

  return profileId;
}
