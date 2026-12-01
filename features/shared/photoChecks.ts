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
