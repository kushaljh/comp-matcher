// Your Card — the profile the other side of the floor sees once matched.
// Sign-out and delete-account live in Settings now (verified working there);
// this screen only edits the card itself.
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Screen, TextField } from '../../../theme/components';
import { useTheme } from '../../../theme/ThemeProvider';
import { useSignedPhotoUrl } from '../../../features/shared/photo';
import { ProfilePhotoTile } from '../../../features/shared/ProfilePhotoTile';
import { keepPickedPhoto, pickedPhotoError } from '../../../features/shared/photoChecks';
import { useIsAdmin } from '../../../features/admin/hooks';
import { ContactsSection } from '../../../features/profile/components/ContactsSection';
import { EntriesSection } from '../../../features/profile/components/EntriesSection';
import { HistorySection } from '../../../features/profile/components/HistorySection';
import { MediaSection } from '../../../features/profile/components/MediaSection';
import { ValuesEditor } from '../../../features/profile/components/ValuesEditor';
import {
  useCurrentUserId,
  useMyProfile,
  useUpdateProfile,
  useUploadPhoto,
} from '../../../features/profile/hooks';
import { useReportError } from '../../../features/shared/ErrorModal';
import { useErrorModalFor } from '../../../features/shared/ErrorModal';


export default function ProfileScreen() {
  const reportError = useReportError();
  const router = useRouter();
  const { colors, fonts, fs } = useTheme();
  const { data: profile, profileId, isLoading, isError, error } = useMyProfile();
  const loadError = useErrorModalFor(error, "Couldn't load your profile.", { reload: true });
  const { data: userId } = useCurrentUserId();
  const { data: isAdmin } = useIsAdmin();

  const updateProfile = useUpdateProfile(profileId);
  const uploadPhoto = useUploadPhoto(profileId, userId ?? undefined);
  // photo_url holds a storage path; the bucket is private.
  const photoUri = useSignedPhotoUrl(profile?.photo_url);

  const [initialized, setInitialized] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [values, setValues] = useState<string[]>([]);
  const [city, setCity] = useState('');
  const [stateRegion, setStateRegion] = useState('');
  const [country, setCountry] = useState('');
  const [photoError, setPhotoError] = useState<string | null>(null);

  useEffect(() => {
    if (profile && !initialized) {
      setDisplayName(profile.display_name);
      setBio(profile.bio ?? '');
      setValues(profile.values);
      setCity(profile.city ?? '');
      setStateRegion(profile.state ?? '');
      setCountry(profile.country ?? '');
      setInitialized(true);
    }
  }, [profile, initialized]);

  if (isLoading) {
    return (
      <Screen style={styles.centered}>
        <ActivityIndicator color={colors.brass} />
      </Screen>
    );
  }

  if (isError) {
    return (
      <Screen style={styles.centered}>
        <Text style={{ fontFamily: fonts.body, fontSize: fs(14), color: colors.red, textAlign: 'center' }}>
          {loadError ?? "Couldn't load your profile."}
        </Text>
      </Screen>
    );
  }

  if (!profile) {
    return (
      <Screen style={styles.centered}>
        <Text style={{ fontFamily: fonts.body, fontSize: fs(14), color: colors.red, textAlign: 'center' }}>
          Complete your profile setup to continue.
        </Text>
      </Screen>
    );
  }

  const isDirty =
    displayName !== profile.display_name ||
    bio !== (profile.bio ?? '') ||
    JSON.stringify(values) !== JSON.stringify(profile.values) ||
    city !== (profile.city ?? '') ||
    stateRegion !== (profile.state ?? '') ||
    country !== (profile.country ?? '');

  const pickPhoto = async () => {
    setPhotoError(null);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setPhotoError('Photo library permission is required to change your photo.');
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
    let uri: string;
    try {
      uri = await keepPickedPhoto(result.assets[0]);
    } catch (err) {
      setPhotoError(reportError(err, "We couldn't read that photo. Please choose another."));
      return;
    }
    uploadPhoto.mutate(uri, {
      onError: (err) => setPhotoError(reportError(err, "Couldn't save that photo. Please try again.")),
    });
  };

  const handleSave = () => {
    updateProfile.mutate({
      display_name: displayName.trim(),
      bio: bio.trim() || null,
      values,
      // All three are independently optional — blank means "not saying".
      city: city.trim() || null,
      state: stateRegion.trim() || null,
      country: country.trim() || null,
    });
  };

  const monoLabel = {
    fontFamily: fonts.mono,
    fontSize: fs(9),
    letterSpacing: 1.6,
    textTransform: 'uppercase' as const,
    color: colors.ink2,
  };

  return (
    <Screen style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View>
          <Text style={{ fontFamily: fonts.display, fontSize: fs(25), letterSpacing: 1.2, color: colors.ink }}>
            Your Profile
          </Text>
          <Text style={{ fontFamily: fonts.body, fontSize: fs(14), color: colors.ink2, marginTop: 5 }}>
            This is the card the other side of the floor sees.
          </Text>
          <View style={styles.deco}>
            <View style={[styles.decoRule, { backgroundColor: colors.cardLine }]} />
            <View style={[styles.diamond, { backgroundColor: colors.brass }]} />
            <View style={[styles.diamond, { borderWidth: 1, borderColor: colors.cardLine }]} />
            <View style={[styles.decoRule, { backgroundColor: colors.cardLine }]} />
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.photoRow}>
            <ProfilePhotoTile
              uri={photoUri}
              initial={profile.display_name}
              busy={uploadPhoto.isPending}
              onPress={pickPhoto}
              decorative
            />
            <View style={styles.photoText}>
              <Text style={monoLabel}>Portrait</Text>
              <Pressable
                onPress={pickPhoto}
                disabled={uploadPhoto.isPending}
                accessibilityRole="button"
                style={{ marginTop: 6 }}
              >
                <Text
                  style={{
                    fontFamily: fonts.condensedSemi,
                    fontSize: fs(13),
                    letterSpacing: 0.6,
                    color: colors.brass,
                  }}
                >
                  Change photo
                </Text>
              </Pressable>
              <Text style={{ fontFamily: fonts.body, fontSize: fs(12.5), color: colors.ink2, marginTop: 6 }}>
                Your first photo. Add more below.
              </Text>
            </View>
          </View>
          {photoError ? (
            <Text style={{ fontFamily: fonts.body, fontSize: fs(13), color: colors.red }}>{photoError}</Text>
          ) : null}
        </View>

        <View style={styles.section}>
          <TextField label="Name" value={displayName} onChangeText={setDisplayName} />

          <View style={styles.fieldGap}>
            <TextField
              label="Your pitch"
              value={bio}
              onChangeText={setBio}
              multiline
              numberOfLines={4}
              style={styles.bioInput}
            />
          </View>

          <View style={styles.fieldGap}>
            <Text style={[monoLabel, { marginBottom: 6 }]}>Local scene · optional</Text>
            <TextField label="City" value={city} onChangeText={setCity} />
            {/* "State / region", not "State" — most countries don't have states,
                and every part of this is optional. */}
            <TextField label="State / region" value={stateRegion} onChangeText={setStateRegion} />
            <TextField label="Country" value={country} onChangeText={setCountry} />
          </View>

          <Button
            title={updateProfile.isPending ? 'Saving…' : 'Save changes'}
            onPress={handleSave}
            disabled={!isDirty || updateProfile.isPending}
          />
        </View>

        <View style={styles.section}>
          <MediaSection profileId={profileId} userId={userId ?? undefined} />
        </View>

        <View style={styles.section}>
          <ContactsSection profileId={profileId} />
        </View>

        <View style={styles.section}>
          <EntriesSection profileId={profileId} />
        </View>

        <View style={styles.section}>
          <ValuesEditor values={values} onChange={setValues} />
        </View>

        <View style={styles.section}>
          <HistorySection profileId={profileId} />
        </View>

        {/* Admin has its own tab now (06 in the rail). This shortcut stays for
            the habit, and because the tab bar is easy to miss on a phone. */}
        {isAdmin ? (
          <View style={[styles.section, styles.adminRow]}>
            <Button title="Admin" variant="secondary" onPress={() => router.push('/admin')} />
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    padding: 0,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
    gap: 22,
  },
  deco: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 13,
    width: 240,
  },
  decoRule: {
    flex: 1,
    height: 1,
  },
  diamond: {
    width: 5,
    height: 5,
    transform: [{ rotate: '45deg' }],
  },
  section: {
    gap: 10,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  photoText: {
    flex: 1,
    minWidth: 0,
  },
  fieldGap: {
    marginTop: 4,
  },
  bioInput: {
    minHeight: 90,
    textAlignVertical: 'top',
  },
  adminRow: {
    marginTop: 8,
  },
});
