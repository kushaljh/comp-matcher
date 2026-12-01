-- ============================================================================
-- Comp Matcher — onboarding saves all at once, or not at all
-- ============================================================================
-- The onboarding Finish button used to make five separate requests: upsert the
-- profile, delete + insert contacts, delete + insert competition history. If
-- any request after the first failed, the profile row was already saved.
-- AuthGate decides "onboarded" purely on whether a profiles row exists
-- (features/auth/useHasProfile.ts), so on the next load that dancer was let
-- into the app with no contacts at all — skipping the one-contact rule that
-- makes a match worth anything. A real way to hit it: two contacts on the same
-- platform, which violates profile_contacts' unique (profile_id, platform)
-- only AFTER the profile had been written.
--
-- So the whole write is one function call. A function runs in a single
-- transaction, so if any statement in it raises, every earlier statement is
-- rolled back and no profiles row survives: the dancer stays in onboarding
-- and can simply press Finish again.
--
-- Why SECURITY INVOKER, unlike the admin RPCs: this is a dancer writing their
-- own rows, which the existing RLS policies already allow and limit correctly
-- (profiles_insert requires app membership; the contacts and history policies
-- require the row to belong to the caller's own profile). Running as the
-- caller keeps every one of those checks in force; the function only adds
-- atomicity and the required-field rules below.
--
-- The rules here are the database's own floor, not a copy of the client's
-- validation: photo, display name, at least one contact, one per platform.
-- Contact FORMAT (phone, handle, email) stays client-side, in
-- features/profile/contactValidation.ts, as it was before.
--
-- The photo is uploaded to Storage before this is called; storage writes
-- cannot join a database transaction. A failed call leaves at most an unused
-- file under the dancer's own folder, never a half-made profile.
-- ============================================================================

create or replace function public.complete_onboarding(
  p_display_name text,
  p_photo_url    text,
  p_contacts     jsonb,
  p_values       text[] default '{}',
  p_bio          text   default null,
  p_city         text   default null,
  p_state        text   default null,
  p_country      text   default null,
  p_history      jsonb  default '[]'
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid        uuid := (select auth.uid());
  v_profile_id uuid;
begin
  if v_uid is null then
    raise exception 'You need to be signed in to finish onboarding.' using errcode = '28000';
  end if;

  if coalesce(btrim(p_display_name), '') = '' then
    raise exception 'A display name is required.' using errcode = '22023';
  end if;

  if coalesce(btrim(p_photo_url), '') = '' then
    raise exception 'A profile photo is required.' using errcode = '22023';
  end if;

  if jsonb_typeof(p_contacts) is distinct from 'array' or jsonb_array_length(p_contacts) = 0 then
    raise exception 'At least one contact is required.' using errcode = '22023';
  end if;

  -- The unique constraint would catch this too, but with a message no dancer
  -- could act on.
  if (select count(distinct c ->> 'platform') from jsonb_array_elements(p_contacts) c)
       <> jsonb_array_length(p_contacts) then
    raise exception 'Only one contact per platform. Remove the duplicate and try again.' using errcode = '22023';
  end if;

  if p_history is not null and jsonb_typeof(p_history) <> 'array' then
    raise exception 'Competition history must be a list.' using errcode = '22023';
  end if;

  -- Upsert, not insert: re-running onboarding (e.g. after this very function
  -- failed partway on an older build) must not trip over a leftover row.
  insert into public.profiles (user_id, display_name, photo_url, "values", bio, city, state, country)
  values (
    v_uid,
    btrim(p_display_name),
    p_photo_url,
    coalesce(p_values, '{}'),
    nullif(btrim(p_bio), ''),
    nullif(btrim(p_city), ''),
    nullif(btrim(p_state), ''),
    nullif(btrim(p_country), '')
  )
  on conflict (user_id) do update set
    display_name = excluded.display_name,
    photo_url    = excluded.photo_url,
    "values"     = excluded."values",
    bio          = excluded.bio,
    city         = excluded.city,
    state        = excluded.state,
    country      = excluded.country
  returning id into v_profile_id;

  delete from public.profile_contacts where profile_id = v_profile_id;
  insert into public.profile_contacts (profile_id, platform, handle)
  select v_profile_id, c.platform, btrim(c.handle)
  from jsonb_to_recordset(p_contacts) as c (platform public.contact_platform, handle text);

  delete from public.competition_history where profile_id = v_profile_id;
  insert into public.competition_history (profile_id, event_name, year, contest_name, placement)
  select v_profile_id, btrim(h.event_name), h.year, btrim(h.contest_name), nullif(btrim(h.placement), '')
  from jsonb_to_recordset(coalesce(p_history, '[]')) as h (event_name text, year int, contest_name text, placement text);

  return v_profile_id;
end;
$$;

comment on function public.complete_onboarding(text, text, jsonb, text[], text, text, text, text, jsonb) is
  'Onboarding''s Finish: writes the profile, contacts and history in one transaction, so a failure leaves no profiles row and AuthGate keeps the dancer in onboarding.';

revoke execute on function public.complete_onboarding(text, text, jsonb, text[], text, text, text, text, jsonb) from public, anon;
grant execute on function public.complete_onboarding(text, text, jsonb, text[], text, text, text, text, jsonb) to authenticated;
