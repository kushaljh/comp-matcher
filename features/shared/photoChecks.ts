// Checks on a photo the dancer just picked, before it is uploaded.
//
// Shared by every photo picker (onboarding, the profile's main photo, and the
// extra-photos section) so a photo rejected in one place is rejected in all.
//
// What is checked, and why:
//   - type: uploads are stored as image/jpeg (features/auth/api.ts), so a GIF
//     or a non-image would be mislabelled. Unknown type (some platforms don't
//     report one) is let through rather than blocking a real photo.
//   - size on disk: a huge file is slow to upload on a phone connection and
//     slow for every partner who opens the card.
//   - pixel size: the card fills most of a phone screen; anything smaller than
//     MIN_PHOTO_SIDE on its short side looks visibly blurry there.
// The picker's own `quality` setting already re-encodes the image, so there is
// no separate compression step here.

import type { ImagePickerAsset } from 'expo-image-picker';
import { Platform } from 'react-native';

export const MIN_PHOTO_SIDE = 400;
export const MAX_PHOTO_MB = 15;

export function pickedPhotoError(asset: ImagePickerAsset): string | null {
  const mime = asset.mimeType?.toLowerCase();
  if (mime && (!mime.startsWith('image/') || mime === 'image/gif')) {
    return "That file isn't supported. Use a JPEG, PNG or HEIC photo.";
  }

  if (asset.fileSize && asset.fileSize > MAX_PHOTO_MB * 1024 * 1024) {
    return `That photo is over ${MAX_PHOTO_MB} MB. Pick a smaller one.`;
  }

  // 0 or missing means the platform didn't report dimensions; don't guess.
  if (asset.width && asset.height) {
    if (Math.min(asset.width, asset.height) < MIN_PHOTO_SIDE) {
      return `That photo is too small (${asset.width}×${asset.height}). Pick one at least ${MIN_PHOTO_SIDE} pixels on each side so it stays sharp.`;
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Keeping hold of a picked photo until it is uploaded.
//
// On web, expo-image-picker returns a `blob:` URL that still points at the
// ORIGINAL file on the device; the bytes aren't read until something fetches
// it. Onboarding only uploads at Finish, often minutes later. On Android
// Chrome, a photo picked from Google Photos or another provider can stop
// being readable in that time, and reading it then fails with a bare
// "TypeError: Failed to fetch" — before any request leaves the device. The
// preview keeps showing it, because the image was already decoded for
// display. Dancers saw "Failed to fetch" under Finish with no way forward.
//
// So every picker copies the bytes into memory the moment the photo is
// picked, and uploads read from that copy. Native file:// URIs don't go
// stale this way, so they pass through untouched.
// ---------------------------------------------------------------------------


export class PhotoReadError extends Error {
  constructor() {
    super("We couldn't read that photo from your device. Please choose it again.");
    this.name = 'PhotoReadError';
  }
}

/**
 * A URI for the picked photo that stays readable until upload. Call it right
 * after picking. Throws PhotoReadError if the photo can't be read even now.
 */
export async function keepPickedPhoto(asset: ImagePickerAsset): Promise<string> {
  if (Platform.OS !== 'web') return asset.uri;
  try {
    const source: Blob = asset.file ?? (await (await fetch(asset.uri)).blob());
    const bytes = await source.arrayBuffer();
    const copy = new Blob([bytes], { type: asset.mimeType || source.type || 'image/jpeg' });
    URL.revokeObjectURL(asset.uri);
    return URL.createObjectURL(copy);
  } catch {
    throw new PhotoReadError();
  }
}

/** The photo's bytes, for upload. A failed read becomes a PhotoReadError. */
export async function readLocalPhotoBytes(uri: string): Promise<ArrayBuffer> {
  try {
    const response = await fetch(uri);
    return await response.arrayBuffer();
  } catch {
    throw new PhotoReadError();
  }
}

/**
 * True for a request that never got a response: offline, DNS, a blocked
 * request. Matched on the message, not the type: supabase-js catches the
 * browser's TypeError and re-wraps it (StorageUnknownError, PostgrestError
 * whose message is "TypeError: Failed to fetch"), so `instanceof TypeError`
 * misses most real cases.
 */
export function isNetworkFailure(err: unknown): boolean {
  const message = (err as { message?: unknown } | null)?.message;
  return (
    typeof message === 'string' &&
    /failed to fetch|network ?request failed|networkerror|load failed/i.test(message)
  );
}
