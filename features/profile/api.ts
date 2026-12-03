// Data access for the Profile feature: my profile, contacts, competition
// history, and my contest entries, plus account actions (sign out / delete).
import { supabase } from '../../lib/supabase';
import { readLocalPhotoBytes } from '../shared/photoChecks';
import { isEventOver } from '../events/eventDates';
import type { Enums, Tables } from '../../lib/database.types';

export type Profile = Tables<'profiles'>;
export type ProfileContact = Tables<'profile_contacts'>;
export type HistoryRow = Tables<'competition_history'>;

export type MyEntry = {
  id: string;
  contestId: string;
  contestName: string;
  eventName: string;
  division: Enums<'division'>;
  role: Enums<'dance_role'>;
  note: string | null;
};

type RawEntryRow = {
  id: string;
  contest_id: string;
  division: Enums<'division'>;
  role: Enums<'dance_role'>;
  note: string | null;
  contest: { name: string; event: { name: string; end_date: string } | null } | null;
};

export async function fetchMyProfileId(): Promise<string | null> {
  const { data, error } = await supabase.rpc('get_my_profile_id');
  if (error) throw error;
  return data ?? null;
}

export async function fetchCurrentUserId(): Promise<string | null> {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  return data.user?.id ?? null;
}

export async function fetchMyProfile(profileId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', profileId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function updateProfile(
  profileId: string,
  patch: {
    display_name: string;
    bio: string | null;
    values: string[];
    city: string | null;
    state: string | null;
    country: string | null;
  }
): Promise<void> {
  const { error } = await supabase.from('profiles').update(patch).eq('id', profileId);
  if (error) throw error;
}

// Fetches the image at `localUri`, converts it to an ArrayBuffer (the
// approach Supabase documents for Expo — RN's fetch/Blob does not reliably
// upload raw bytes otherwise), and uploads it to the shared profile-photos
// bucket under the caller's own folder (enforced by storage RLS).
//
// Returns the object PATH, not a URL: the bucket is private, so there is no
// permanent fetchable address. Rendering goes through
// features/shared/photo.ts's signing hook.
export async function uploadProfilePhoto(userId: string, localUri: string): Promise<string> {
  const arrayBuffer = await readLocalPhotoBytes(localUri);
  const path = `${userId}/avatar-${Date.now()}.jpg`;

  const { error: uploadError } = await supabase.storage
    .from('profile-photos')
    .upload(path, arrayBuffer, { contentType: 'image/jpeg', upsert: true });
  if (uploadError) throw uploadError;

  return path;
}

/** `photoPath` is a storage object path — see uploadProfilePhoto. */
export async function updatePhotoUrl(profileId: string, photoPath: string): Promise<void> {
  const { error } = await supabase.from('profiles').update({ photo_url: photoPath }).eq('id', profileId);
  if (error) throw error;
}

// --- Contacts ----------------------------------------------------------------

export async function fetchContacts(profileId: string): Promise<ProfileContact[]> {
  const { data, error } = await supabase
    .from('profile_contacts')
    .select('*')
    .eq('profile_id', profileId)
    .order('platform');
  if (error) throw error;
  return data ?? [];
}

export async function addContact(
  profileId: string,
  platform: Enums<'contact_platform'>,
  handle: string
): Promise<void> {
  const { error } = await supabase
    .from('profile_contacts')
    .insert({ profile_id: profileId, platform, handle });
  if (error) throw error;
}

export async function updateContactHandle(id: string, handle: string): Promise<void> {
  const { error } = await supabase.from('profile_contacts').update({ handle }).eq('id', id);
  if (error) throw error;
}

export async function deleteContact(id: string): Promise<void> {
  const { error } = await supabase.from('profile_contacts').delete().eq('id', id);
  if (error) throw error;
}

// --- Competition history ------------------------------------------------------

export async function fetchHistory(profileId: string): Promise<HistoryRow[]> {
  const { data, error } = await supabase
    .from('competition_history')
    .select('*')
    .eq('profile_id', profileId)
    .order('year', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function addHistory(
  profileId: string,
  entry: { event_name: string; year: number; contest_name: string; placement: string | null }
): Promise<void> {
  const { error } = await supabase
    .from('competition_history')
    .insert({ profile_id: profileId, ...entry });
  if (error) throw error;
}

export async function updateHistory(
  id: string,
  entry: { event_name: string; year: number; contest_name: string; placement: string | null }
): Promise<void> {
  const { error } = await supabase.from('competition_history').update(entry).eq('id', id);
  if (error) throw error;
}

export async function deleteHistory(id: string): Promise<void> {
  const { error } = await supabase.from('competition_history').delete().eq('id', id);
  if (error) throw error;
}

// --- My entries ----------------------------------------------------------------

export async function fetchMyEntries(profileId: string): Promise<MyEntry[]> {
  const { data, error } = await supabase
    .from('entries')
    .select('id, contest_id, division, role, note, contest:contests(name, event:events(name, end_date))')
    .eq('profile_id', profileId);
  if (error) throw error;

  // Entries in events that are over are no longer active: same rule as the
  // swipe picker (features/swipe/data.ts) and the database.
  const rows = ((data ?? []) as unknown as RawEntryRow[]).filter(
    (row) => !(row.contest?.event && isEventOver(row.contest.event.end_date))
  );
  return rows.map((row) => ({
    id: row.id,
    contestId: row.contest_id,
    contestName: row.contest?.name ?? 'Unknown contest',
    eventName: row.contest?.event?.name ?? 'Unknown event',
    division: row.division,
    role: row.role,
    note: row.note,
  }));
}

export async function deleteEntry(id: string): Promise<void> {
  const { error } = await supabase.from('entries').delete().eq('id', id);
  if (error) throw error;
}

// --- Account -------------------------------------------------------------------

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function deleteMyAccount(): Promise<void> {
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  await signOut();
}

// --- Gallery photos + spotlight clips -------------------------------------------

export type GalleryPhoto = Tables<'profile_photos'>;
export type Clip = Tables<'profile_clips'>;

export async function fetchGalleryPhotos(profileId: string): Promise<GalleryPhoto[]> {
  const { data, error } = await supabase
    .from('profile_photos')
    .select('*')
    .eq('profile_id', profileId)
    .order('position');
  if (error) throw error;
  return data ?? [];
}

// Position is "one past the current last" rather than a count, so removing a
// middle photo and adding another can't collide on the unique (profile,
// position) index.
export async function addGalleryPhoto(
  profileId: string,
  userId: string,
  localUri: string
): Promise<void> {
  const path = await uploadProfilePhoto(userId, localUri);
  const existing = await fetchGalleryPhotos(profileId);
  const nextPosition = existing.reduce((max, p) => Math.max(max, p.position), -1) + 1;
  const { error } = await supabase
    .from('profile_photos')
    .insert({ profile_id: profileId, path, position: nextPosition });
  if (error) throw error;
}

// Removes the storage object too — otherwise deleting a photo would leave the
// bytes behind forever, still readable by any signed-in user who kept a path.
export async function deleteGalleryPhoto(photo: GalleryPhoto): Promise<void> {
  const { error } = await supabase.from('profile_photos').delete().eq('id', photo.id);
  if (error) throw error;
  await supabase.storage.from('profile-photos').remove([photo.path]);
}

export async function fetchClips(profileId: string): Promise<Clip[]> {
  const { data, error } = await supabase
    .from('profile_clips')
    .select('*')
    .eq('profile_id', profileId)
    .order('position');
  if (error) throw error;
  return data ?? [];
}

export async function addClip(
  profileId: string,
  clip: { platform: Enums<'clip_platform'>; url: string; videoId: string | null }
): Promise<void> {
  const existing = await fetchClips(profileId);
  const nextPosition = existing.reduce((max, c) => Math.max(max, c.position), -1) + 1;
  const { error } = await supabase.from('profile_clips').insert({
    profile_id: profileId,
    platform: clip.platform,
    url: clip.url,
    video_id: clip.videoId,
    position: nextPosition,
  });
  if (error) throw error;
}

export async function deleteClip(id: string): Promise<void> {
  const { error } = await supabase.from('profile_clips').delete().eq('id', id);
  if (error) throw error;
}
