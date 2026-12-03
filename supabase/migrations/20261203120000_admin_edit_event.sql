-- ============================================================================
-- Dance Matchr — admins can correct an event's details
-- ============================================================================
-- Events are entered once, by whoever suggests them, and until now an admin
-- could only approve, reject, or add contests. A wrong date, a typo in the
-- name, a moved venue or a new website meant deleting the event — and with
-- it every contest, entry and swipe hanging off it.
--
-- admin_update_event() edits the descriptive fields in place: name, location,
-- start/end date, website and Facebook links. Nothing else — not status (that
-- is approve/reject), not who suggested it.
--
-- Why an RPC when events_admin_update (20260728100000_admin.sql) already lets
-- an admin UPDATE any column: the project rule since the admin panel is that
-- anything an admin DOES goes through a security-definer function, for two
-- reasons that both apply here.
--   1. It can be logged. A date change moves every dancer entered in that
--      event's contests, so it belongs in admin_actions next to suspensions
--      and invite grants — who changed what, from what, to what. RLS can't
--      write a log row.
--   2. It can validate. The table has no rule that the end date is on or
--      after the start, or that links are http(s). The suggest form checks
--      both client-side (features/events/eventValidation.ts); this enforces
--      the same floor server-side for the admin path.
-- The existing policy is left in place: approveEvent still uses it, and
-- narrowing it is a separate change.
--
-- Messages a person will read are raised with 22023 / no_data_found, which
-- the app shows inline (features/shared/userMessage.ts, OUR_SQLSTATES);
-- 'not authorized' is not meant for people and becomes the error modal.
-- ============================================================================

create or replace function public.admin_update_event(
  p_event_id     uuid,
  p_name         text,
  p_location     text,
  p_start_date   date,
  p_end_date     date,
  p_website_url  text default null,
  p_facebook_url text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_old     public.events;
  v_name    text := btrim(coalesce(p_name, ''));
  v_loc     text := btrim(coalesce(p_location, ''));
  v_web     text := nullif(btrim(coalesce(p_website_url, '')), '');
  v_fb      text := nullif(btrim(coalesce(p_facebook_url, '')), '');
  v_changes jsonb := '{}'::jsonb;
begin
  if not exists (
    select 1 from public.admin_users a
    where a.user_id = v_uid
  ) then
    raise exception 'not authorized' using errcode = 'insufficient_privilege';
  end if;

  if v_name = '' then
    raise exception 'An event needs a name.' using errcode = '22023';
  end if;
  if v_loc = '' then
    raise exception 'An event needs a location.' using errcode = '22023';
  end if;
  if p_start_date is null or p_end_date is null then
    raise exception 'An event needs a start and an end date.' using errcode = '22023';
  end if;
  if p_end_date < p_start_date then
    raise exception 'The end date can''t be before the start date.' using errcode = '22023';
  end if;
  if (v_web is not null and v_web !~* '^https?://.+')
     or (v_fb is not null and v_fb !~* '^https?://.+') then
    raise exception 'Links must start with http:// or https://.' using errcode = '22023';
  end if;

  select * into v_old from public.events where id = p_event_id for update;
  if not found then
    raise exception 'That event no longer exists.' using errcode = 'no_data_found';
  end if;

  -- Only what actually changed goes in the log, as {field: {from, to}}.
  if v_old.name is distinct from v_name then
    v_changes := v_changes || jsonb_build_object('name', jsonb_build_object('from', v_old.name, 'to', v_name));
  end if;
  if v_old.location is distinct from v_loc then
    v_changes := v_changes || jsonb_build_object('location', jsonb_build_object('from', v_old.location, 'to', v_loc));
  end if;
  if v_old.start_date is distinct from p_start_date then
    v_changes := v_changes || jsonb_build_object('start_date', jsonb_build_object('from', v_old.start_date, 'to', p_start_date));
  end if;
  if v_old.end_date is distinct from p_end_date then
    v_changes := v_changes || jsonb_build_object('end_date', jsonb_build_object('from', v_old.end_date, 'to', p_end_date));
  end if;
  if v_old.website_url is distinct from v_web then
    v_changes := v_changes || jsonb_build_object('website_url', jsonb_build_object('from', v_old.website_url, 'to', v_web));
  end if;
  if v_old.facebook_url is distinct from v_fb then
    v_changes := v_changes || jsonb_build_object('facebook_url', jsonb_build_object('from', v_old.facebook_url, 'to', v_fb));
  end if;

  -- Saving without changing anything is not an action worth a log row.
  if v_changes = '{}'::jsonb then
    return;
  end if;

  update public.events
     set name         = v_name,
         location     = v_loc,
         start_date   = p_start_date,
         end_date     = p_end_date,
         website_url  = v_web,
         facebook_url = v_fb
   where id = p_event_id;

  perform public.log_admin_action(
    'edit_event',
    null,
    v_name,
    jsonb_build_object('event_id', p_event_id, 'changes', v_changes)
  );
end;
$$;

comment on function public.admin_update_event(uuid, text, text, date, date, text, text) is
  'Admin edit of an event''s name, location, dates and links; validates and logs what changed to admin_actions as edit_event.';

revoke execute on function public.admin_update_event(uuid, text, text, date, date, text, text) from public, anon;
grant  execute on function public.admin_update_event(uuid, text, text, date, date, text, text) to authenticated;
