// When an event is over. The same rule as the database's event_is_over()
// (supabase/migrations/20261203130000_past_events.sql): event dates are plain
// calendar dates with no time zone, and dancers are spread across zones, so
// an event counts as over only once its end date has passed in the LAST time
// zone to finish the day, UTC-12. Using the device's UTC date instead ended
// events on the evening of their last day in the Americas.

/** Today's date in UTC-12, as YYYY-MM-DD: the last place on earth still on "today". */
export function lastTimeZoneToday(now: Date = new Date()): string {
  return new Date(now.getTime() - 12 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** True once the event's last day is over everywhere. `endDate` is YYYY-MM-DD. */
export function isEventOver(endDate: string, now: Date = new Date()): boolean {
  return endDate < lastTimeZoneToday(now);
}
