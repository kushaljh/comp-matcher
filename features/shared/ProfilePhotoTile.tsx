// The dancer's main photo, as they see it while choosing it.
//
// One component for both places a dancer picks their main photo: onboarding
// and profile editing. They used to draw it separately and drifted — a circle
// in one, a portrait tile in the other. It is a circle because that is how
// the photo appears once a match happens (features/matches/components.tsx);
// the full-card crop is shown separately, by the card preview in onboarding.

import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { onPhoto } from '../../theme/palette';

const SIZE = 88;

export function ProfilePhotoTile({
  uri,
  initial,
  busy = false,
  decorative = false,
  onPress,
}: {
  /** Local file or signed URL. Null shows the initial instead. */
  uri: string | null | undefined;
  /** Shown when there is no photo yet: the first letter of the name, if any. */
  initial: string;
  /** Uploading: shows a spinner and ignores taps. */
  busy?: boolean;
  /**
   * The screen already has its own labelled "Choose / Change photo" control
   * beside the tile. The tile stays tappable, but screen readers and keyboard
   * focus skip it, so there aren't two identical controls in a row.
   */
  decorative?: boolean;
  onPress: () => void;
}) {
  const { colors, fonts, fs } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      {...(decorative
        ? {
            accessible: false,
            focusable: false,
            'aria-hidden': true,
            importantForAccessibility: 'no-hide-descendants' as const,
            accessibilityElementsHidden: true,
          }
        : { accessibilityRole: 'button' as const, accessibilityLabel: uri ? 'Change photo' : 'Choose photo' })}
    >
      <View style={[styles.tile, { borderColor: colors.brass }]}>
        {uri ? (
          <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <View style={[styles.fill, { backgroundColor: colors.surface2 }]}>
            <Text style={{ fontFamily: fonts.serif, fontSize: fs(30), color: colors.brass }}>
              {initial.trim().charAt(0).toUpperCase() || '?'}
            </Text>
          </View>
        )}
        {busy ? (
          <View style={[styles.fill, styles.busy, { backgroundColor: colors.scrim }]}>
            <ActivityIndicator color={onPhoto.ink} />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  busy: {
    opacity: 0.85,
  },
});
