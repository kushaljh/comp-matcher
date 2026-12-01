// "This is how partners see you": the swipe-deck card, built from a draft
// profile that hasn't been saved yet.
//
// Renders CardContent, the same component the deck itself uses, so the
// preview cannot drift from the real card. It is static: no gestures, no
// photo paging, and only the main photo (extra photos are added after
// onboarding, on the profile screen).

import { StyleSheet, View } from 'react-native';
import { CardContent } from './CardContent';
import type { DeckCard } from './types';

export type CardPreviewDraft = {
  displayName: string;
  bio: string;
  city: string;
  state: string;
  country: string;
  values: string[];
};

// The deck's card stretches to fill the screen; this fixes it at a phone-like
// proportion so it reads as the same card at a smaller size.
const WIDTH = 260;
const ASPECT = 0.68;

export function CardPreview({ draft, photoUri }: { draft: CardPreviewDraft; photoUri: string | null }) {
  // Only the fields CardContent reads matter; the ids are placeholders.
  // Role and division are per contest entry, so the role line says so
  // instead of inventing one.
  const card: DeckCard = {
    profile_id: 'preview',
    entry_id: 'preview',
    display_name: draft.displayName.trim() || 'Your name',
    bio: draft.bio.trim() || null,
    city: draft.city.trim() || null,
    state: draft.state.trim() || null,
    country: draft.country.trim() || null,
    values: draft.values,
    photo_url: null,
    note: null,
    is_test: false,
    role: 'follower',
    division: 'novice',
  };

  return (
    <View style={styles.frame} pointerEvents="none">
      <CardContent
        card={card}
        roleLine="Lead or follow"
        photoUri={photoUri}
        photoCount={photoUri ? 1 : 0}
        photoIndex={0}
        showHint={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: WIDTH,
    maxWidth: '100%',
    aspectRatio: ASPECT,
    alignSelf: 'center',
  },
});
