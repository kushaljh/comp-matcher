import { Link, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { signUpWithEmail } from '../../features/auth/api';
import { Button, Screen, TextField } from '../../theme/components';
import { useTheme } from '../../theme/ThemeProvider';
import { useReportError } from '../../features/shared/ErrorModal';

export default function SignUpScreen() {
  const reportError = useReportError();
  const { colors, fonts, fs } = useTheme();
  // Invite links (features/invites/inviteLink.ts) land here with ?code=...,
  // so someone following one never has to retype it.
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [inviteCode, setInviteCode] = useState(code ?? '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);

  async function handleSignUp() {
    setError(null);
    if (!inviteCode.trim()) {
      setError('Enter the invite code a member shared with you.');
      return;
    }
    if (!email.trim()) {
      setError('Enter your email address.');
      return;
    }
    if (!password) {
      setError('Choose a password.');
      return;
    }
    setLoading(true);
    // A bad code is meant to be refused by the before_user_created hook
    // (hook_require_invite) with a readable 403, which passes straight
    // through. If the hook isn't switched on in Supabase Auth, the same code
    // is refused later by the signup trigger instead, and that arrives as an
    // opaque 500 — so the fallback names the invite code, the usual cause.
    // Either way no auth user is created.
    const { data, error: signUpError } = await signUpWithEmail(
      email.trim(),
      password,
      inviteCode.trim()
    );
    setLoading(false);
    if (signUpError) {
      setError(
        reportError(
          signUpError,
          "We couldn't create your account. Check your invite code (it may be mistyped or already used) and try again."
        )
      );
      return;
    }
    if (!data.session) {
      // "Confirm email" is on for this project: signUp succeeds but issues
      // no session until the user clicks the emailed confirmation link.
      setConfirmationSent(true);
      return;
    }
    // A session came back immediately (confirmation disabled for this
    // project) — AuthGate reacts to the auth-state-change event and routes
    // straight to onboarding.
  }

  if (confirmationSent) {
    return (
      <Screen style={styles.centered}>
        <Text style={{ fontFamily: fonts.display, fontSize: fs(24), letterSpacing: 1, color: colors.ink, marginBottom: 16, textAlign: 'center' }}>
          Check your email
        </Text>
        <Text style={{ fontFamily: fonts.body, fontSize: fs(15), color: colors.ink2, textAlign: 'center' }}>
          We sent a confirmation link to {email.trim()}. Confirm your address, then come back and
          sign in.
        </Text>
        <Link href="/(auth)/sign-in" style={[styles.link, { color: colors.brass, fontFamily: fonts.body, fontSize: fs(14) }]}>
          Back to sign in
        </Link>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Text
          style={{
            fontFamily: fonts.display,
            fontSize: fs(28),
            letterSpacing: 1,
            color: colors.ink,
            marginBottom: 24,
            textAlign: 'center',
          }}
        >
          Create an account
        </Text>
        <Text
          style={{
            fontFamily: fonts.body,
            fontSize: fs(14),
            lineHeight: fs(21),
            color: colors.ink2,
            marginBottom: 20,
            textAlign: 'center',
          }}
        >
          Dance Matchr is invite only. Enter the code a member shared with you.
        </Text>
        <TextField
          label="Invite code"
          value={inviteCode}
          onChangeText={setInviteCode}
          autoCapitalize="characters"
          autoCorrect={false}
        />
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
        />
        {error ? (
          <Text style={{ color: colors.red, fontFamily: fonts.body, fontSize: fs(13), marginBottom: 8 }}>
            {error}
          </Text>
        ) : null}
        <Button
          title="Sign up"
          onPress={handleSignUp}
          loading={loading}
          disabled={loading}
        />
        <Link href="/(auth)/sign-in" style={[styles.link, { color: colors.brass, fontFamily: fonts.body, fontSize: fs(14) }]}>
          Already have an account? Sign in
        </Link>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingVertical: 32, gap: 8 },
  centered: { alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  link: {
    textAlign: 'center',
    marginTop: 16,
  },
});
