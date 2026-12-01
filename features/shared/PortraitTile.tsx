// The dancer's main photo, as they see it while choosing it.
//
// One component for both places a dancer picks their first photo: onboarding
// and profile editing. They used to draw it separately and drifted — a circle
// in onboarding, a portrait tile in the profile — so the dancer saw a
// different crop depending on where they were. Portrait matches the swipe
// deck, which is where partners actually see the photo.

import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';

export function PortraitTile({
  uri,
  initial,
  busy = false,
  onPress,
}: {
  /** Local file or signed URL. Null shows the initial instead. */
  uri: string | null | undefined;
  /** Shown when there is no photo yet: the first letter of the name, if any. */
  initial: string;
  /** Uploading: dims the tile, shows a spinner, and ignores taps. */
  busy?: boolean;
  onPress: () => void;
}) {
  const { colors, fonts, fs, radii } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={uri ? 'Change photo' : 'Choose photo'}
    >
      <View style={[styles.tile, { borderColor: colors.brass, borderRadius: radii.rSm }]}>
        {uri ? (
          <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <View style={[styles.fill, { backgroundColor: colors.surface2 }]}>
            <Text style={{ fontFamily: fonts.serif, fontSize: fs(30), color: colors.brass }}>
              {initial.charAt(0).toUpperCase() || '?'}
            </Text>
          </View>
        )}
        {busy ? (
          <View style={[styles.fill, styles.busy, { backgroundColor: colors.scrim }]}>
            <ActivityIndicator color={colors.ink} />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: 92,
    aspectRatio: 3 / 4,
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
