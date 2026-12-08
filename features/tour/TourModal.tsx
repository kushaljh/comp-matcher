// The first-run tour: a full-screen overlay, not a route — every file under
// app/ becomes a URL and could turn up in the nav. Mounted once in the tabs
// layout, so it appears the first time a dancer lands in the signed-in app and
// can be reopened from Settings ("Take the tour again").

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsAdmin } from '../admin/hooks';
import { useSession } from '../auth/SessionProvider';
import { Button } from '../../theme/components';
import { useTheme } from '../../theme/ThemeProvider';
import { tourStepsFor } from './steps';
import { clearTourRequest, useTourRequested, useTourSeen } from './tourState';

const COLUMN_MAX = 560;
const GUTTER = 20;

export function TourModal() {
  const { session } = useSession();
  const userId = session?.user.id;
  const { seen, markSeen } = useTourSeen(userId);
  const requested = useTourRequested();
  const adminQuery = useIsAdmin();
  const isAdmin = adminQuery.data === true;

  // Wait for the admin answer before opening on first run, so "Step 2 of 6"
  // doesn't become "of 7" a beat later.
  const adminSettled = !adminQuery.isLoading;
  const open = requested || (seen === 'unseen' && adminSettled);

  const close = useCallback(() => {
    clearTourRequest();
    markSeen();
  }, [markSeen]);

  if (!open) return null;
  return <TourBody isAdmin={isAdmin} onClose={close} />;
}

function TourBody({ isAdmin, onClose }: { isAdmin: boolean; onClose: () => void }) {
  const { colors, fonts, fs, radii, reduceMotion } = useTheme();
  const { width, height } = useWindowDimensions();
  const steps = useMemo(() => tourStepsFor(isAdmin), [isAdmin]);
  const [index, setIndex] = useState(0);
  const safeIndex = Math.min(index, steps.length - 1);
  const step = steps[safeIndex];
  const last = safeIndex === steps.length - 1;

  const slide = useRef(new Animated.Value(1)).current;
  const direction = useRef(1);

  const go = useCallback(
    (delta: number) => {
      const next = Math.max(0, Math.min(steps.length - 1, safeIndex + delta));
      if (next === safeIndex) return;
      direction.current = delta;
      setIndex(next);
      if (!reduceMotion) {
        slide.setValue(0);
        Animated.timing(slide, {
          toValue: 1,
          duration: 220,
          useNativeDriver: Platform.OS !== 'web',
        }).start();
      }
    },
    [reduceMotion, safeIndex, slide, steps.length]
  );

  const next = useCallback(() => (last ? onClose() : go(1)), [go, last, onClose]);

  // Arrow keys and Escape on web; Modal's onRequestClose covers Android back.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') go(-1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [go, next]);

  // The picture keeps its aspect ratio, fits the column and never takes more
  // than 55% of the viewport height.
  const colWidth = Math.min(width, COLUMN_MAX) - GUTTER * 2;
  const aspect = step.imageSize.width / step.imageSize.height;
  const imgW = Math.min(colWidth, height * 0.55 * aspect);
  const imgH = imgW / aspect;

  const animatedStyle = reduceMotion
    ? null
    : {
        opacity: slide,
        transform: [
          { translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [24 * direction.current, 0] }) },
        ],
      };

  return (
    <Modal visible animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onClose}>
      <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]}>
        <View style={styles.column}>
          <View style={styles.topRow}>
            <Text
              accessibilityLabel={`Step ${safeIndex + 1} of ${steps.length}`}
              style={{ fontFamily: fonts.mono, fontSize: fs(11), letterSpacing: 2, color: colors.ink2, textTransform: 'uppercase' }}
            >
              {`Step ${safeIndex + 1} of ${steps.length}`}
            </Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Skip the tour"
              hitSlop={10}
              style={styles.skip}
            >
              <Text
                style={{
                  fontFamily: fonts.condensedSemi,
                  fontSize: fs(13),
                  letterSpacing: 1.8,
                  textTransform: 'uppercase',
                  color: colors.brass,
                }}
              >
                Skip
              </Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            <Animated.View style={[styles.stepBody, animatedStyle]}>
              <Image
                source={step.image}
                accessibilityLabel={step.imageAlt}
                style={{
                  width: imgW,
                  height: imgH,
                  borderRadius: radii.rSm,
                  borderWidth: 1,
                  borderColor: colors.cardLine,
                  backgroundColor: colors.surface,
                }}
                resizeMode="cover"
              />
              <Text
                accessibilityRole="header"
                style={{
                  fontFamily: fonts.display,
                  fontSize: fs(25),
                  lineHeight: fs(32),
                  letterSpacing: 1,
                  color: colors.ink,
                  textAlign: 'center',
                }}
              >
                {step.title}
              </Text>
              <Text
                style={{
                  fontFamily: fonts.body,
                  fontSize: fs(16),
                  lineHeight: fs(24),
                  color: colors.ink2,
                  textAlign: 'center',
                }}
              >
                {step.body}
              </Text>
            </Animated.View>
          </ScrollView>

          <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {steps.map((s, i) => (
              <View
                key={s.key}
                style={[
                  styles.dot,
                  {
                    backgroundColor: i === safeIndex ? colors.brass : 'transparent',
                    borderColor: i === safeIndex ? colors.brass : colors.cardLine,
                  },
                ]}
              />
            ))}
          </View>

          <View style={styles.footer}>
            {safeIndex > 0 ? (
              <View style={styles.footerCell}>
                <Button title="Back" variant="secondary" onPress={() => go(-1)} />
              </View>
            ) : null}
            <View style={styles.footerCell}>
              <Button title={last ? "Let's dance" : 'Next'} onPress={next} />
            </View>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: COLUMN_MAX,
    alignSelf: 'center',
    paddingHorizontal: GUTTER,
    paddingBottom: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 16,
    paddingBottom: 8,
    minHeight: 48,
  },
  skip: { paddingVertical: 8, paddingHorizontal: 4 },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingVertical: 8 },
  stepBody: { alignItems: 'center', gap: 16 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingVertical: 14 },
  dot: { width: 8, height: 8, borderRadius: 999, borderWidth: 1 },
  footer: { flexDirection: 'row', gap: 12 },
  footerCell: { flex: 1 },
});
