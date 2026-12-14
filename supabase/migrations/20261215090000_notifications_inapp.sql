-- E1: in-app notifications + per-category preferences + one entry point for every recipient (participant or staff).
--
--   public.notifications (already there, read/update-own RLS) gets a readable text, a link and a replay key.
--   private.notify_profile() writes the in-app row and, if the person wants it and has an address, queues the e-mail in
--   the existing outbox. A replayed fact (same dedupe key) writes nothing twice. Critical categories cannot be switched off.
--   Anti-spam: past 5 optional e-mails in an hour to one person the extra ones stay in the app only (reason 'throttled').

alter table public.notifications
  add column title text check (title is null or char_length(title) <= 120),
  add column body text check (body is null or char_length(body) <= 500),
  add column href text check (href is null or (href ~ '^/[^/]' and char_length(href) <= 300)),
  add column category text check (category is null or category ~ '^[a-z]{3,20}$'),
  add column event_id uuid references public.events (id) on delete cascade,
  add column dedupe_key text check (dedupe_key is null or char_length(dedupe_key) <= 120);
create unique index notifications_dedupe on public.notifications (profile_id, dedupe_key) where dedupe_key is not null;
create index notifications_unread_idx on public.notifications (profile_id, created_at desc) where read_at is null;

create table public.notification_channel_preferences (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  category text not null check (category ~ '^[a-z]{3,20}$'),
  in_app boolean not null default true,
  email boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (profile_id, category)
);
alter table public.notification_channel_preferences enable row level security;
revoke all on public.notification_channel_preferences from anon, authenticated;
grant select, insert, update (in_app, email, updated_at) on public.notification_channel_preferences to authenticated;
create policy ncp_select_own on public.notification_channel_preferences for select to authenticated
  using (profile_id = (select auth.uid()));
create policy ncp_insert_own on public.notification_channel_preferences for insert to authenticated
  with check (profile_id = (select auth.uid()) and category not in ('account', 'payment'));
create policy ncp_update_own on public.notification_channel_preferences for update to authenticated
  using (profile_id = (select auth.uid()) and category not in ('account', 'payment'))
  with check (profile_id = (select auth.uid()) and category not in ('account', 'payment'));

create function private.notify_profile(
  p_profile_id uuid,
  p_kind text,
  p_dedupe_key text,
  p_category text,
  p_title text,
  p_body text,
  p_href text default null,
  p_event_id uuid default null,
  p_email_lines text[] default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_nid bigint;
  v_in_app boolean;
  v_pref public.notification_channel_preferences;
  v_critical boolean := p_category in ('account', 'payment');
  v_email text;
  v_recent integer;
  v_want_email boolean;
begin
  if p_dedupe_key is null or p_kind is null or p_category is null then
    raise exception 'invalid_notification' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_profile_id) then
    return null;
  end if;
  select * into v_pref from public.notification_channel_preferences where profile_id = p_profile_id and category = p_category;

  v_in_app := v_critical or coalesce(v_pref.in_app, true);
  if v_in_app then
    insert into public.notifications (profile_id, kind, payload, title, body, href, category, event_id, dedupe_key)
    values (p_profile_id, p_kind, '{}'::jsonb, left(p_title, 120), left(p_body, 500), p_href, p_category, p_event_id, p_dedupe_key)
    on conflict (profile_id, dedupe_key) where dedupe_key is not null do nothing
    returning id into v_nid;
    if v_nid is null then
      return null; -- replayed fact: nothing is written or sent twice
    end if;
  end if;

  v_want_email := v_critical or coalesce(v_pref.email, true);
  if v_want_email then
    select email into v_email from public.profiles where id = p_profile_id;
    select count(*) into v_recent from public.notification_outbox
     where recipient_id = p_profile_id and channel = 'email' and service and created_at > now() - interval '1 hour'
       and (skipped_reason is distinct from 'throttled');
    insert into public.notification_outbox (kind, object_key, recipient_id, channel, audience, service, event_id, vars, status, skipped_reason, closed_at)
    values (
      p_kind, p_dedupe_key, p_profile_id, 'email', 'self', true, p_event_id,
      case when v_email is null or (not v_critical and v_recent >= 5) then '{}'::jsonb
           else jsonb_build_object('generic', jsonb_build_object('title', p_title, 'lines', to_jsonb(coalesce(p_email_lines, array[p_body])), 'href', p_href)) end,
      case when v_email is null or (not v_critical and v_recent >= 5) then 'skipped'::public.notification_status else 'queued'::public.notification_status end,
      case when v_email is null then 'no_email' when not v_critical and v_recent >= 5 then 'throttled' end,
      case when v_email is null or (not v_critical and v_recent >= 5) then now() end)
    on conflict (kind, object_key, recipient_id, channel) do nothing;
  end if;
  return v_nid;
end $$;
revoke all on function private.notify_profile(uuid, text, text, text, text, text, text, uuid, text[]) from public;

-- Service role entry point (the application's notify()).
create function public.notify_profile(
  p_profile_id uuid, p_kind text, p_dedupe_key text, p_category text, p_title text, p_body text,
  p_href text default null, p_event_id uuid default null, p_email_lines text[] default null
) returns bigint
language sql security definer set search_path = '' as $$
  select private.notify_profile(p_profile_id, p_kind, p_dedupe_key, p_category, p_title, p_body, p_href, p_event_id, p_email_lines);
$$;
revoke all on function public.notify_profile(uuid, text, text, text, text, text, text, uuid, text[]) from public, anon, authenticated;
grant execute on function public.notify_profile(uuid, text, text, text, text, text, text, uuid, text[]) to service_role;

-- Read side for the bell: unread count + latest items, own rows only (RLS), no service role needed.
create function public.notifications_unread_count() returns integer
language sql stable security invoker set search_path = '' as $$
  select count(*)::integer from public.notifications where profile_id = (select auth.uid()) and read_at is null;
$$;
revoke all on function public.notifications_unread_count() from public, anon;
grant execute on function public.notifications_unread_count() to authenticated;

create function public.notifications_mark_all_read() returns integer
language plpgsql security invoker set search_path = '' as $$
declare v_n integer;
begin
  update public.notifications set read_at = now() where profile_id = (select auth.uid()) and read_at is null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.notifications_mark_all_read() from public, anon;
grant execute on function public.notifications_mark_all_read() to authenticated;

-- Realtime: the bell listens to its own rows (RLS applies); polling every 60 s stays the fallback.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- A new registration tells the event managers (once per file: the dedupe key is the registration).
create function private.notify_organizers_on_registration() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ev public.events;
  p public.participants;
  m record;
begin
  if new.to_status not in ('pending_payment', 'reserved_cash') then
    return new;
  end if;
  select e.* into ev from public.events e join public.registrations r on r.event_id = e.id where r.id = new.registration_id;
  select pa.* into p from public.participants pa join public.registrations r on r.participant_id = pa.id where r.id = new.registration_id;
  if ev.id is null then
    return new;
  end if;
  for m in
    select distinct mb.profile_id from public.members mb
     where mb.organization_id = ev.organization_id and mb.role = 'event_manager'
       and (mb.event_id is null or mb.event_id = ev.id) and (mb.expires_at is null or mb.expires_at > now())
  loop
    perform private.notify_profile(
      m.profile_id, 'inapp.organizer.registration_new', 'reg:' || new.registration_id::text, 'organizer',
      'Nouvelle inscription', left(coalesce(p.first_name, 'Une personne') || ' s''est inscrite à ' || ev.name || '.', 500),
      '/staff', ev.id, null);
  end loop;
  return new;
end $$;
create trigger registration_organizers_notify after insert on public.registration_status_history
  for each row execute function private.notify_organizers_on_registration();
