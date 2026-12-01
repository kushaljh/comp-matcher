import { useMutation } from '@tanstack/react-query';
import { useState, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../theme/components';
import { fontSizes, fontWeights, radii, spacing } from '../../theme/tokens';
import { useAdminColors, type AdminColors } from '../../theme/adminColors';
import type { Enums } from '../../lib/database.types';
import { SCRAPE_CONTESTS_ENDPOINT } from './scrapeConfig';
import { useErrorModalFor } from '../shared/ErrorModal';

export type ContestSuggestion = {
  name: string;
  divisions: Enums<'division'>[];
};

async function scrapeContests(websiteUrl: string): Promise<ContestSuggestion[]> {
  const res = await fetch(
    `${SCRAPE_CONTESTS_ENDPOINT}?url=${encodeURIComponent(websiteUrl)}`
  );
  const body = await res.json().catch(() => null);
  if (!body?.ok) {
    // The scraper's 4xx messages are written for people ("Not a valid URL.");
    // its 5xx ones carry raw upstream text and status codes. Carrying the
    // status lets readableMessage send 5xx (and an unreadable body) to the
    // "Something went wrong" modal instead of printing it.
    const status = res.ok || !body ? Math.max(res.status, 500) : res.status;
    throw Object.assign(new Error(body?.error ?? "Couldn't scan that site."), { status });
  }
  return body.contests as ContestSuggestion[];
}

type ScanContestsSectionProps = {
  websiteUrl: string;
  // Present on approved events: tapping a suggestion prefills the add-contest
  // form. Absent on pending events: suggestions render read-only with a note.
  onPick?: (suggestion: ContestSuggestion) => void;
};

// "Scan site for contests" button + suggestion list. The scraper only ever
// SUGGESTS — nothing is written until the admin reviews and taps Add.
export function ScanContestsSection({ websiteUrl, onPick }: ScanContestsSectionProps) {
  const colors = useAdminColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [suggestions, setSuggestions] = useState<ContestSuggestion[] | null>(null);
  const scanMutation = useMutation({
    mutationFn: () => scrapeContests(websiteUrl),
    onSuccess: setSuggestions,
  });
  const scanError = useErrorModalFor(scanMutation.error, "Couldn't scan that site.");

  return (
    <View style={styles.wrap}>
      <Button
        title={scanMutation.isPending ? 'Scanning…' : 'Scan site for contests'}
        variant="secondary"
        onPress={() => scanMutation.mutate()}
        loading={scanMutation.isPending}
      />

      {scanMutation.isError && scanError ? (
        <Text style={styles.errorText}>
          {scanError}
        </Text>
      ) : null}

      {suggestions !== null && suggestions.length === 0 ? (
        <Text style={styles.emptyText}>
          Nothing recognized on that page — add contests manually.
        </Text>
      ) : null}

      {suggestions && suggestions.length > 0 ? (
        <View style={styles.list}>
          <Text style={styles.listLabel}>
            {onPick
              ? 'Found on the site — tap one to prefill the form:'
              : 'Found on the site (addable after approving):'}
          </Text>
          {suggestions.map((s) => {
            const row = (
              <View style={styles.suggestionRow}>
                <Text style={styles.suggestionName}>{s.name}</Text>
                <Text style={styles.suggestionDivisions}>
                  {s.divisions.length ? s.divisions.join(', ') : 'no divisions detected'}
                </Text>
              </View>
            );
            return onPick ? (
              <Pressable key={s.name} onPress={() => onPick(s)} style={styles.pickable}>
                {row}
              </Pressable>
            ) : (
              <View key={s.name} style={styles.pickable}>
                {row}
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function makeStyles(colors: AdminColors) {
  return StyleSheet.create({
    wrap: {
      marginTop: spacing.sm,
      gap: spacing.xs,
    },
    errorText: {
      color: colors.red,
      fontSize: fontSizes.xs,
    },
    emptyText: {
      color: colors.textSecondary,
      fontSize: fontSizes.xs,
    },
    list: {
      gap: spacing.xs,
    },
    listLabel: {
      fontSize: fontSizes.xs,
      fontWeight: fontWeights.medium,
      color: colors.textSecondary,
    },
    pickable: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.md,
      backgroundColor: colors.creamDark,
      paddingVertical: spacing.xs,
      paddingHorizontal: spacing.sm,
    },
    suggestionRow: {
      gap: 2,
    },
    suggestionName: {
      fontSize: fontSizes.sm,
      fontWeight: fontWeights.semibold,
      color: colors.textPrimary,
    },
    suggestionDivisions: {
      fontSize: fontSizes.xs,
      color: colors.textSecondary,
      textTransform: 'capitalize',
    },
  });
}
