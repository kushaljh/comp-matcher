// Onboarding wizard: single scrollable form (not a multi-step flow — nothing
// here has a hard ordering dependency, so paging would only add navigation
// state for no benefit).
//
// Required: a photo, a display name, and at least one valid contact. Any
// competition-history row the dancer started must be complete.
//
// Finish is always pressable. It used to sit disabled until everything was
// valid, with only a small "Still need …" line under it, and dancers couldn't
// tell what was blocking them. Now pressing it with something wrong lists
// every problem above the button (each one scrolls to its section) and turns
// on the inline error under each field.

import * as ImagePicker from 'expo-image-picker';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ContactPlatform } from '../../../features/auth/api';
import { submitOnboarding } from '../../../features/auth/api';
import { CONTACT_PLATFORMS, PLATFORM_LABELS } from '../../../features/auth/constants';
import { validateContact } from '../../../features/profile/contactValidation';
import {
  contactDisplayValue,
  contactFieldProps,
  liveContactError,
} from '../../../features/profile/contactField';
import { historyRowProblems } from '../../../features/profile/historyValidation';
import { ValuesField } from '../../../features/auth/ValuesField';
import { ProfilePhotoTile } from '../../../features/shared/ProfilePhotoTile';
import {
  isNetworkFailure,
  keepPickedPhoto,
  PhotoReadError,
  pickedPhotoError,
} from '../../../features/shared/photoChecks';
import { CardPreview } from '../../../features/swipe/CardPreview';
import { useSession } from '../../../features/auth/SessionProvider';
import { hasProfileQueryKey } from '../../../features/auth/useHasProfile';
import { useInviterName } from '../../../features/auth/useInviterName';
import { Button, Card, Screen, TextField } from '../../../theme/components';
import { useTheme } from '../../../theme/ThemeProvider';
import { radii, spacing } from '../../../theme/tokens';

// `touched` rides on the row rather than in a parallel array so that removing a
// contact can't leave the flags pointing at the wrong rows.
type ContactDraft = { platform: ContactPlatform; handle: string; touched: boolean };
type HistoryDraft = { event_name: string; year: string; contest_name: string; placement: string };

// The sections a problem can point at; each Card records its scroll offset.
type Section = 'photo' | 'name' | 'contacts' | 'history';
type Problem = { section: Section; message: string };

function historyRowStarted(h: HistoryDraft): boolean {
  return !!(h.event_name.trim() || h.contest_name.trim() || h.year.trim() || h.placement.trim());
}

function historyProblems(h: HistoryDraft): string[] {
  return historyRowProblems({ eventName: h.event_name, year: h.year, contestName: h.contest_name });
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { colors, fonts, fs } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        {
          borderRadius: radii.pill,
          borderColor: selected ? colors.brass : colors.line,
          backgroundColor: selected ? colors.brass : 'transparent',
        },
      ]}
    >
      <Text
        style={{
          fontFamily: selected ? fonts.condensedSemi : fonts.condensed,
          fontSize: fs(13),
          textTransform: 'capitalize',
          color: selected ? colors.bg : colors.ink,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export default function OnboardingScreen() {
  const { colors, fonts, fs } = useTheme();
  const { session } = useSession();
  const queryClient = useQueryClient();
  const router = useRouter();
  const { data: inviterName } = useInviterName();

  const scrollRef = useRef<ScrollView>(null);
  const sectionY = useRef<Partial<Record<Section, number>>>({});

  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [selectedValues, setSelectedValues] = useState<string[]>([]);
  const [bio, setBio] = useState('');
  const [city, setCity] = useState('');
  const [stateRegion, setStateRegion] = useState('');
  const [country, setCountry] = useState('');

  const [contacts, setContacts] = useState<ContactDraft[]>([{ platform: 'instagram', handle: '', touched: false }]);
  const [history, setHistory] = useState<HistoryDraft[]>([]);

  // Flips on at the first Finish press with problems, and stays on: from then
  // every error is shown, and the list shrinks live as each one is fixed.
  const [showErrors, setShowErrors] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handlePickPhoto() {
    setPhotoError(null);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setPhotoError('Photo library permission is required to choose a profile photo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (result.canceled || !result.assets[0]) return;
    const problem = pickedPhotoError(result.assets[0]);
    if (problem) {
      setPhotoError(problem);
      return;
    }
    try {
      // Copied into memory now: the upload only happens at Finish, and on
      // Android Chrome the original file can stop being readable by then.
      setPhotoUri(await keepPickedPhoto(result.assets[0]));
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "We couldn't read that photo. Please choose another.");
    }
  }

  function updateContact(index: number, patch: Partial<ContactDraft>) {
    setContacts((prev) => prev.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  }
  // Phone numbers are regrouped as they're typed; every other platform is left
  // exactly as entered. See features/profile/contactField.ts.
  function changeContactHandle(index: number, text: string) {
    setContacts((prev) =>
      prev.map((c, i) =>
        i === index ? { ...c, handle: contactDisplayValue(c.platform, text) } : c
      )
    );
  }
  // Switching platform changes which rules apply, so the row goes back to
  // untouched rather than carrying a complaint raised under the old ones.
  function changeContactPlatform(index: number, platform: ContactPlatform) {
    setContacts((prev) =>
      prev.map((c, i) =>
        i === index
          ? { ...c, platform, handle: contactDisplayValue(platform, c.handle), touched: false }
          : c
      )
    );
  }
  function addContact() {
    setContacts((prev) => [...prev, { platform: 'instagram', handle: '', touched: false }]);
  }
  function removeContact(index: number) {
    setContacts((prev) => prev.filter((_, i) => i !== index));
  }

  function updateHistory(index: number, patch: Partial<HistoryDraft>) {
    setHistory((prev) => prev.map((h, i) => (i === index ? { ...h, ...patch } : h)));
  }
  function addHistory() {
    setHistory((prev) => [...prev, { event_name: '', year: '', contest_name: '', placement: '' }]);
  }
  function removeHistory(index: number) {
    setHistory((prev) => prev.filter((_, i) => i !== index));
  }

  const filledContacts = contacts.filter((c) => c.handle.trim().length > 0);

  // Validity is computed for every filled row; `touched` (or a Finish press)
  // only decides whether the message is on screen yet.
  //
  // One contact per platform: profile_contacts is unique on (profile, platform)
  // and complete_onboarding refuses duplicates. Profile editing enforces the
  // same thing by only offering platforms not yet used (ContactsSection).
  const seenPlatforms = new Set<ContactPlatform>();
  const contactValidity = contacts.map((c) => {
    if (!c.handle.trim()) return null;
    const duplicate = seenPlatforms.has(c.platform);
    seenPlatforms.add(c.platform);
    return (
      liveContactError(c.platform, c.handle) ??
      (duplicate
        ? `You already added a ${PLATFORM_LABELS[c.platform]} contact. Keep one, or switch this one to another platform.`
        : null)
    );
  });
  const contactErrors = contacts.map((c, i) => (c.touched || showErrors ? contactValidity[i] : null));

  // A history row the dancer started must be complete (or cleared) — silently
  // dropping it would lose what they typed. Fully blank rows are ignored.
  const historyErrors = history.map((h) => (historyRowStarted(h) ? historyProblems(h) : []));

  const problems: Problem[] = [];
  if (!photoUri) problems.push({ section: 'photo', message: 'Add a profile photo.' });
  if (!displayName.trim()) problems.push({ section: 'name', message: 'Add a display name.' });
  if (filledContacts.length === 0) {
    problems.push({ section: 'contacts', message: 'Add at least one contact.' });
  }
  contacts.forEach((c, i) => {
    const error = contactValidity[i];
    if (error) {
      problems.push({ section: 'contacts', message: `Contact ${i + 1} (${PLATFORM_LABELS[c.platform]}): ${error}` });
    }
  });
  historyErrors.forEach((errors, i) => {
    if (errors.length > 0) {
      problems.push({ section: 'history', message: `Competition ${i + 1}: ${errors.join(', ')}.` });
    }
  });

  function scrollToSection(section: Section) {
    const y = sectionY.current[section];
    if (y !== undefined) scrollRef.current?.scrollTo({ y: Math.max(0, y - spacing.md), animated: true });
  }

  function recordSection(section: Section) {
    return (e: { nativeEvent: { layout: { y: number } } }) => {
      sectionY.current[section] = e.nativeEvent.layout.y;
    };
  }

  async function handleSubmit() {
    setSubmitError(null);
    if (problems.length > 0 || !photoUri) {
      // The list renders right above the button, where the dancer already is,
      // so there's no need to scroll anywhere.
      setShowErrors(true);
      return;
    }
    if (!session) return;

    setSubmitting(true);
    try {
      await submitOnboarding({
        userId: session.user.id,
        photoUri,
        displayName: displayName.trim(),
        values: selectedValues,
        bio: bio.trim() ? bio.trim() : null,
        city: city.trim() || null,
        state: stateRegion.trim() || null,
        country: country.trim() || null,
        // Store the canonical form, not the raw text. Every filled row is
        // valid here: an invalid one is in `problems` and stopped us above.
        contacts: filledContacts.map((c) => {
          const result = validateContact(c.platform, c.handle);
          return { platform: c.platform, handle: result.ok ? result.value : c.handle.trim() };
        }),
        // Likewise every started row is complete; blank rows are skipped.
        history: history.filter(historyRowStarted).map((h) => ({
          event_name: h.event_name.trim(),
          contest_name: h.contest_name.trim(),
          year: Number(h.year.trim()),
          placement: h.placement.trim() ? h.placement.trim() : null,
        })),
      });

      // Update the cache synchronously so AuthGate's next check (right after
      // this navigation) sees hasProfile=true instead of a stale cached
      // `false`, which would otherwise bounce us straight back here.
      queryClient.setQueryData(hasProfileQueryKey(session.user.id), true);
      router.replace('/(tabs)/swipe');
    } catch (err) {
      if (err instanceof PhotoReadError) {
        // The photo can't be read any more: clear it, so the photo section
        // asks for it again and the Finish list includes it.
        setPhotoUri(null);
        setPhotoError(err.message);
        setShowErrors(true);
        setSubmitError(err.message);
      } else if (isNetworkFailure(err)) {
        setSubmitError("Couldn't reach Dance Matchr. Check your connection, then press Finish again.");
      } else {
        setSubmitError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const sectionLabel = { fontFamily: fonts.condensedSemi, fontSize: fs(13), color: colors.ink };
  const caption = { fontFamily: fonts.body, fontSize: fs(12), color: colors.ink2 };
  const errorText = { fontFamily: fonts.body, fontSize: fs(13), color: colors.red };

  const shownProblems = showErrors ? problems : [];

  return (
    <Screen>
      <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={{ fontFamily: fonts.display, fontSize: fs(26), letterSpacing: 1, color: colors.ink }}>
            Set up your profile
          </Text>
          {inviterName ? (
            <Text style={{ fontFamily: fonts.body, fontSize: fs(14), color: colors.ink2 }}>
              {inviterName} invited you. Welcome to the floor.
            </Text>
          ) : null}
        </View>

        <Card style={styles.card} onLayout={recordSection('photo')}>
          <Text style={sectionLabel}>Photo</Text>
          <View style={styles.photoRow}>
            <ProfilePhotoTile uri={photoUri} initial={displayName} onPress={handlePickPhoto} decorative />
            <Button title={photoUri ? 'Change photo' : 'Choose photo'} variant="secondary" onPress={handlePickPhoto} />
          </View>
          {photoError ? (
            <Text style={errorText}>{photoError}</Text>
          ) : showErrors && !photoUri ? (
            <Text style={errorText}>Add a profile photo.</Text>
          ) : null}
        </Card>

        <Card style={styles.card} onLayout={recordSection('name')}>
          <TextField
            label="Display name"
            value={displayName}
            onChangeText={setDisplayName}
            error={showErrors && !displayName.trim() ? 'Add a display name.' : undefined}
          />

          <Text style={caption}>
            You pick lead or follow when you enter each contest — not here. You can dance
            either, and both in the same contest.
          </Text>

          <Text style={sectionLabel}>Values (optional)</Text>
          <ValuesField values={selectedValues} onChange={setSelectedValues} />

          <TextField
            label="Bio (optional)"
            value={bio}
            onChangeText={setBio}
            multiline
            numberOfLines={3}
            style={styles.bioInput}
          />

          <Text style={sectionLabel}>Local scene (optional)</Text>
          <Text style={caption}>
            So a partner can see where you&apos;re based. Deliberately not required.
          </Text>
          <TextField label="City" value={city} onChangeText={setCity} />
          {/* "State / region", not "State" — most countries don't have states. */}
          <TextField label="State / region" value={stateRegion} onChangeText={setStateRegion} />
          <TextField label="Country" value={country} onChangeText={setCountry} />
        </Card>

        <Card style={styles.card} onLayout={recordSection('contacts')}>
          <Text style={sectionLabel}>Contacts (at least one required)</Text>
          {contacts.map((contact, index) => (
            <View key={index} style={styles.row}>
              <View style={styles.chipRow}>
                {CONTACT_PLATFORMS.map((p) => (
                  <Chip
                    key={p}
                    label={PLATFORM_LABELS[p]}
                    selected={contact.platform === p}
                    onPress={() => changeContactPlatform(index, p)}
                  />
                ))}
              </View>
              <View style={styles.rowFields}>
                <TextField
                  value={contact.handle}
                  onChangeText={(handle) => changeContactHandle(index, handle)}
                  onBlur={() => updateContact(index, { touched: true })}
                  placeholder="Handle, number, or address"
                  accessibilityLabel={`Contact ${index + 1}, ${PLATFORM_LABELS[contact.platform]}`}
                  style={styles.flexInput}
                  {...contactFieldProps(contact.platform)}
                />
                {contacts.length > 1 ? (
                  <Pressable onPress={() => removeContact(index)}>
                    <Text style={{ fontFamily: fonts.body, fontSize: fs(13), color: colors.red }}>Remove</Text>
                  </Pressable>
                ) : null}
              </View>
              {contactErrors[index] ? (
                <Text style={errorText}>{contactErrors[index]}</Text>
              ) : null}
            </View>
          ))}
          {showErrors && filledContacts.length === 0 ? (
            <Text style={errorText}>Add at least one contact.</Text>
          ) : null}
          <Pressable onPress={addContact}>
            <Text style={{ fontFamily: fonts.condensedSemi, fontSize: fs(13), color: colors.brass }}>
              + Add another contact
            </Text>
          </Pressable>
        </Card>

        <Card style={styles.card} onLayout={recordSection('history')}>
          <Text style={sectionLabel}>Competition history (optional)</Text>
          {history.map((row, index) => (
            <View key={index} style={styles.row}>
              <TextField
                label="Event name"
                value={row.event_name}
                onChangeText={(v) => updateHistory(index, { event_name: v })}
              />
              <TextField
                label="Year"
                value={row.year}
                // Digits only, as in the profile's HistorySection.
                onChangeText={(v) => updateHistory(index, { year: v.replace(/\D/g, '') })}
                keyboardType="numeric"
                maxLength={4}
              />
              <TextField
                label="Contest name"
                value={row.contest_name}
                onChangeText={(v) => updateHistory(index, { contest_name: v })}
              />
              <TextField
                label="Placement (optional)"
                value={row.placement}
                onChangeText={(v) => updateHistory(index, { placement: v })}
              />
              {showErrors && historyErrors[index].length > 0 ? (
                <Text style={errorText}>
                  {capitalize(historyErrors[index].join(', '))}. Fill it in, or remove this entry.
                </Text>
              ) : null}
              <Pressable onPress={() => removeHistory(index)}>
                <Text style={{ fontFamily: fonts.body, fontSize: fs(13), color: colors.red }}>
                  Remove this entry
                </Text>
              </Pressable>
            </View>
          ))}
          <Pressable onPress={addHistory}>
            <Text style={{ fontFamily: fonts.condensedSemi, fontSize: fs(13), color: colors.brass }}>
              + Add a competition
            </Text>
          </Pressable>
        </Card>

        <Card style={styles.card}>
          <Text style={sectionLabel}>Preview</Text>
          <Text style={caption}>How partners see you on The Floor. It updates as you fill in the form.</Text>
          <CardPreview
            photoUri={photoUri}
            draft={{
              displayName,
              bio,
              city,
              state: stateRegion,
              country,
              values: selectedValues,
            }}
          />
        </Card>

        {shownProblems.length > 0 ? (
          <View
            accessibilityRole="alert"
            style={[styles.problems, { borderColor: colors.red, backgroundColor: colors.surface }]}
          >
            <Text style={{ fontFamily: fonts.condensedSemi, fontSize: fs(14), color: colors.red }}>
              {shownProblems.length === 1 ? 'One thing to fix before you finish:' : `${shownProblems.length} things to fix before you finish:`}
            </Text>
            {shownProblems.map((p, i) => (
              <Pressable key={i} onPress={() => scrollToSection(p.section)} accessibilityRole="link">
                <Text style={{ fontFamily: fonts.body, fontSize: fs(13), color: colors.ink }}>
                  • {p.message} <Text style={{ color: colors.brass }}>Show</Text>
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {submitError ? <Text style={errorText}>{submitError}</Text> : null}
        <Button title="Finish" onPress={handleSubmit} loading={submitting} disabled={submitting} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingVertical: spacing.xl, gap: spacing.md },
  header: { gap: spacing.xs },
  card: { gap: spacing.sm },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
  },
  bioInput: { minHeight: 72, textAlignVertical: 'top' },
  row: { gap: spacing.xs, marginBottom: spacing.sm },
  rowFields: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flexInput: { flex: 1 },
  problems: { borderWidth: 1, borderRadius: radii.md, padding: spacing.md, gap: spacing.sm },
});
