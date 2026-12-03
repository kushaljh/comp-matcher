-- ============================================================================
-- Dance Matchr — an event is over once its last day is over, everywhere
-- ============================================================================
-- Nothing stopped a dancer acting on an event that had already happened. The
-- Events tab hid ended events, but only in the client, and nothing in the
-- database stopped someone entering one of its contests or swiping for a
-- partner in it.
--
-- "Deactivated" here is DERIVED from the date, not stored. There is no
-- 'past' status and no scheduled job flipping one: an event is over the
-- moment event_is_over(end_date) says so, so it can never be stale, and an
-- admin who corrects an event's dates (admin_update_event) brings it back
-- without any other step.
--
-- Which "today": events are listed by local calendar date with no time zone,
-- and the dancers are spread across time zones. Using UTC's date would end an
-- event on the evening of its last day in the Americas, while it is still
-- running. So an event counts as over only once its end date has passed in
-- the LAST time zone to finish the day, UTC-12 (POSIX spells it
-- 'Etc/GMT+12'; the sign is inverted). The app uses the same rule
-- (features/events/eventDates.ts).
--
-- What being over blocks, in the database:
--   - entering one of its contests (entries_insert)
--   - recording a swipe in one of its contests (swipes_insert)
-- What it deliberately does not touch: existing entries, swipes and matches.
-- A match made at an event stays a match — and its contact details stay
-- visible — after the event ends.
--
-- Both policies are recreated with their existing conditions unchanged (the
-- suspension checks from 20260728220000_suspend_users.sql) plus the new one.
-- ============================================================================

create or replace function public.event_is_over(p_end_date date)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_end_date < (now() at time zone 'Etc/GMT+12')::date;
$$;

comment on function public.event_is_over(date) is
  'True once an event''s end date has passed in the last time zone (UTC-12). Past events take no new entries or swipes.';

-- Policies run as the caller, so the caller must be able to execute it.
grant execute on function public.event_is_over(date) to anon, authenticated;

-- No new entries in a past event's contests.
drop policy entries_insert on public.entries;
create policy entries_insert on public.entries
  for insert to authenticated
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = entries.profile_id
        and p.user_id = (select auth.uid())
        and p.suspended_at is null
    )
    and exists (
      select 1
      from public.contests c
      join public.events ev on ev.id = c.event_id
      where c.id = entries.contest_id
        and not public.event_is_over(ev.end_date)
    )
  );

-- No new swipes in a past event's contests.
drop policy swipes_insert on public.swipes;
create policy swipes_insert on public.swipes
  for insert to authenticated
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = swipes.swiper_profile_id
        and p.user_id = (select auth.uid())
        and p.suspended_at is null
    )
    and exists (
      select 1 from public.entries e
      where e.contest_id = swipes.contest_id
        and e.profile_id = swipes.swiper_profile_id
        and e.role       = swipes.swiper_role
    )
    and exists (
      select 1
      from public.contests c
      join public.events ev on ev.id = c.event_id
      where c.id = swipes.contest_id
        and not public.event_is_over(ev.end_date)
    )
  );
