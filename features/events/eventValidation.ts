// Rules for an event's descriptive fields, shared by every place they are
// entered: a dancer suggesting an event (app/(tabs)/events/suggest.tsx) and an
// admin correcting one (features/admin/EventDetailsForm.tsx). The database
// enforces the same floor for the admin path in admin_update_event()
// (supabase/migrations/20261203120000_admin_edit_event.sql).

import { isPlausibleUrl } from './format';

export type EventFields = {
  name: string;
  location: string;
  startDate: string | null; // ISO YYYY-MM-DD
  endDate: string | null;
  website: string;
  facebook: string;
};

export type EventFieldErrors = Partial<Record<'name' | 'location' | 'dates' | 'website' | 'facebook', string>>;

export function validateEventFields(f: EventFields): EventFieldErrors {
  const errors: EventFieldErrors = {};
  if (!f.name.trim()) errors.name = 'Required';
  if (!f.location.trim()) errors.location = 'Required';
  if (!f.startDate || !f.endDate) errors.dates = 'Pick the event dates on the calendar';
  else if (f.endDate < f.startDate) errors.dates = "The end date can't be before the start date";
  if (f.website.trim() && !isPlausibleUrl(f.website.trim())) errors.website = 'Must start with http:// or https://';
  if (f.facebook.trim() && !isPlausibleUrl(f.facebook.trim())) errors.facebook = 'Must start with http:// or https://';
  return errors;
}
