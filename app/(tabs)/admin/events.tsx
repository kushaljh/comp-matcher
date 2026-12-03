import { useMemo, useState } from 'react';
// Event moderation: the pending queue, then the approved events whose
// contests need managing. Lifted wholesale from the old /profile/admin screen.

import { Pressable, Text, StyleSheet } from 'react-native';
import { isEventOver } from '../../../features/events/eventDates';
import { AdminGate } from '../../../features/admin/AdminGate';
import { ApprovedEventCard } from '../../../features/admin/ApprovedEventCard';
import { PendingEventCard } from '../../../features/admin/PendingEventCard';
import { useAdminApprovedEvents, useAdminPendingEvents } from '../../../features/admin/hooks';
import { fontSizes, fontWeights, spacing } from '../../../theme/tokens';
import { useAdminColors, type AdminColors } from '../../../theme/adminColors';

export default function AdminEventsScreen() {
  const colors = useAdminColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { data: pendingEvents, isLoading: pendingLoading } = useAdminPendingEvents();
  const { data: approvedEvents, isLoading: approvedLoading } = useAdminApprovedEvents();
  const [showPast, setShowPast] = useState(false);

  // An event is over once its last day has passed everywhere (same rule as
  // the database's event_is_over()). Over events take no new entries or
  // swipes and are hidden from dancers; they stay here so an admin can still
  // review them or correct their dates, which brings them back.
  const upcoming = (approvedEvents ?? []).filter((e) => !isEventOver(e.end_date));
  const past = (approvedEvents ?? []).filter((e) => isEventOver(e.end_date)).reverse();

  return (
    <AdminGate title="Events" back>
      <Text style={styles.sectionTitle}>Pending</Text>
      {pendingLoading ? (
        <Text style={styles.status}>Loading…</Text>
      ) : !pendingEvents || pendingEvents.length === 0 ? (
        <Text style={styles.status}>No pending events.</Text>
      ) : (
        pendingEvents.map((event) => <PendingEventCard key={event.id} event={event} />)
      )}

      <Text style={styles.sectionTitle}>Approved</Text>
      {approvedLoading ? (
        <Text style={styles.status}>Loading…</Text>
      ) : upcoming.length === 0 ? (
        <Text style={styles.status}>No upcoming approved events.</Text>
      ) : (
        upcoming.map((event) => <ApprovedEventCard key={event.id} event={event} />)
      )}

      {past.length > 0 ? (
        <>
          <Pressable accessibilityRole="button" onPress={() => setShowPast((v) => !v)}>
            <Text style={styles.sectionTitle}>
              {showPast ? '▾' : '▸'} Past ({past.length})
            </Text>
          </Pressable>
          <Text style={styles.status}>
            Over and hidden from dancers: no new entries or swipes. Matches made at them are kept.
          </Text>
          {showPast ? past.map((event) => <ApprovedEventCard key={event.id} event={event} />) : null}
        </>
      ) : null}
    </AdminGate>
  );
}

function makeStyles(colors: AdminColors) {
  return StyleSheet.create({
    sectionTitle: {
      fontSize: fontSizes.lg,
      fontWeight: fontWeights.semibold,
      color: colors.textPrimary,
      marginTop: spacing.lg,
      marginBottom: spacing.sm,
    },
    status: {
      fontSize: fontSizes.md,
      color: colors.textSecondary,
    },
  });
}
