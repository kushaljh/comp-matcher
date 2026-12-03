// Inline editor for an event's descriptive fields: name, location, dates and
// links. Used by both admin event cards (pending and approved), so a
// suggestion can be corrected before approval and a live event fixed after.
//
// Same rules as a dancer's suggestion (features/events/eventValidation.ts),
// except past dates are allowed — an admin may be correcting an event that
// has already started. Saving goes through admin_update_event(), which
// validates again and records what changed in the admin log.

import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, TextField } from '../../theme/components';
import { fontSizes, fontWeights, spacing } from '../../theme/tokens';
import { useAdminColors, type AdminColors } from '../../theme/adminColors';
import { DateRangePicker } from '../events/DateRangePicker';
import { validateEventFields, type EventFieldErrors } from '../events/eventValidation';
import { useReportError } from '../shared/ErrorModal';
import type { EventRow } from './api';
import { useUpdateEvent } from './hooks';

export function EventDetailsForm({ event, onDone }: { event: EventRow; onDone: () => void }) {
  const reportError = useReportError();
  const colors = useAdminColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const updateEvent = useUpdateEvent();

  const [name, setName] = useState(event.name);
  const [location, setLocation] = useState(event.location);
  const [startDate, setStartDate] = useState<string | null>(event.start_date);
  const [endDate, setEndDate] = useState<string | null>(event.end_date);
  const [website, setWebsite] = useState(event.website_url ?? '');
  const [facebook, setFacebook] = useState(event.facebook_url ?? '');
  const [errors, setErrors] = useState<EventFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSave() {
    setFormError(null);
    const next = validateEventFields({ name, location, startDate, endDate, website, facebook });
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    try {
      await updateEvent.mutateAsync({
        eventId: event.id,
        name: name.trim(),
        location: location.trim(),
        startDate: startDate!,
        endDate: endDate!,
        websiteUrl: website.trim() || null,
        facebookUrl: facebook.trim() || null,
      });
      onDone();
    } catch (err) {
      setFormError(reportError(err, "Couldn't save the event's details."));
    }
  }

  return (
    <View style={styles.form}>
      <Text style={styles.heading}>Edit event details</Text>
      <TextField label="Event name" value={name} onChangeText={setName} error={errors.name} />
      <TextField label="Location" value={location} onChangeText={setLocation} error={errors.location} />
      <DateRangePicker
        startDate={startDate}
        endDate={endDate}
        onChange={({ startDate: s, endDate: e }) => {
          setStartDate(s);
          setEndDate(e);
        }}
        error={errors.dates}
        allowPast
      />
      <TextField
        label="Website (optional)"
        value={website}
        onChangeText={setWebsite}
        autoCapitalize="none"
        keyboardType="url"
        error={errors.website}
      />
      <TextField
        label="Facebook (optional)"
        value={facebook}
        onChangeText={setFacebook}
        autoCapitalize="none"
        keyboardType="url"
        error={errors.facebook}
      />
      {formError ? <Text style={styles.errorText}>{formError}</Text> : null}
      <View style={styles.buttonRow}>
        <Button title="Save details" onPress={handleSave} loading={updateEvent.isPending} />
        <Button title="Cancel" variant="secondary" onPress={onDone} />
      </View>
    </View>
  );
}

function makeStyles(colors: AdminColors) {
  return StyleSheet.create({
    form: {
      gap: spacing.sm,
      marginBottom: spacing.md,
    },
    heading: {
      fontSize: fontSizes.md,
      fontWeight: fontWeights.semibold,
      color: colors.textPrimary,
    },
    errorText: {
      color: colors.red,
      fontSize: fontSizes.sm,
    },
    buttonRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
      alignItems: 'center',
    },
  });
}
