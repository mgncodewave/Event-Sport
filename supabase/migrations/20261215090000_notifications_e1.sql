-- Lot E1, phase E1: notifications in the application and by e-mail, by preference (D-115 to D-118).
--
--   One entry point, private.notify(): writes the in-app notification once per fact and, when the person wants it and has
--   an address, one e-mail row in the existing outbox (P10, D-114: no second outbox). The participant path
--   (private.queue_notification, which also handles SMS and the guardian rule RG-17) now asks the same preferences.
--   Security and payment messages always go by e-mail. Organizer messages of the same kind are grouped into one e-mail per
--   15 minutes and per event. Every message that gives up after 5 attempts leaves a line in audit_log.

-- ---------------------------------------------------------------------
-- Preferences: one row per (account, category); no row means "everything on".
-- ---------------------------------------------------------------------
create table public.notification_channel_preferences (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  category text not null
    check (category in ('registration', 'documents', 'payment', 'event', 'reminder', 'organizer', 'admin', 'security')),
  in_app boolean not null default true,
  email boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (profile_id, category)
);
alter table public.notification_channel_preferences enable row level security;
revoke all on public.notification_channel_preferences from anon, authenticated;
grant select on public.notification_channel_preferences to authenticated;
create policy notification_channel_preferences_own on public.notification_channel_preferences for select to authenticated
  using (profile_id = (select auth.uid()));
-- No insert, update or delete policy on purpose: writes go through set_notification_preference(), which refuses to turn
-- off a mandatory channel. The primary key (profile_id first) serves the policy.

create function private.notification_category(p_kind text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_kind like 'security.%' or p_kind like 'mfa.%' or p_kind like 'account.%' then 'security'
    when p_kind like 'payment.%' or p_kind like 'refund.%' then 'payment'
    when p_kind like 'documents.%' then 'documents'
    when p_kind like 'event.%' then 'event'
    when p_kind like 'reminder.%' then 'reminder'
    when p_kind like 'organizer.%' then 'organizer'
    when p_kind like 'admin.%' then 'admin'
    else 'registration'
  end
$$;

-- Whether the account wants this kind on this channel ('in_app' or 'email'). Security and payment: always.
create function private.notification_wants(p_profile uuid, p_kind text, p_channel text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when private.notification_category(p_kind) in ('security', 'payment') then true
    else coalesce((select case when p_channel = 'email' then c.email else c.in_app end
                     from public.notification_channel_preferences c
                    where c.profile_id = p_profile and c.category = private.notification_category(p_kind)), true)
  end
$$;
revoke all on function private.notification_wants(uuid, text, text) from public;

create function public.set_notification_preference(p_category text, p_in_app boolean, p_email boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_category in ('security', 'payment') and not (p_in_app and p_email) then
    raise exception 'mandatory_channel' using errcode = '22023';
  end if;
  insert into public.notification_channel_preferences (profile_id, category, in_app, email)
  values (v_uid, p_category, p_in_app, p_email)
  on conflict (profile_id, category) do update set in_app = excluded.in_app, email = excluded.email, updated_at = now();
end $$;
revoke all on function public.set_notification_preference(text, boolean, boolean) from public, anon;
grant execute on function public.set_notification_preference(text, boolean, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- The entry point. p_digest_minutes groups the e-mails of one kind for one event into one message per window (organizer
-- messages); the message leaves at the end of the window and says how many facts it covers.
-- ---------------------------------------------------------------------
create function private.notify(
  p_profile uuid,
  p_kind text,
  p_object_key text,
  p_payload jsonb default '{}'::jsonb,
  p_email boolean default true,
  p_event_id uuid default null,
  p_registration_id uuid default null,
  p_digest_minutes integer default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_new boolean;
  v_address text;
  v_bucket bigint;
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
begin
  if p_profile is null then
    return;
  end if;
  v_new := not exists (select 1 from public.notifications n
                        where n.profile_id = p_profile and n.kind = p_kind and n.payload ->> 'object' = p_object_key);
  if v_new and private.notification_wants(p_profile, p_kind, 'in_app') then
    insert into public.notifications (profile_id, kind, payload)
    values (p_profile, p_kind, jsonb_strip_nulls(v_payload || jsonb_build_object(
      'object', p_object_key, 'event_id', p_event_id, 'registration_id', p_registration_id)));
  end if;

  if not p_email or not private.notification_wants(p_profile, p_kind, 'email') then
    return;
  end if;
  select pr.email into v_address from public.profiles pr where pr.id = p_profile;
  if v_address is null then
    return;
  end if;
  if p_digest_minutes is null then
    insert into public.notification_outbox (kind, object_key, recipient_id, channel, audience, event_id, registration_id, vars)
    values (p_kind, p_object_key, p_profile, 'email', 'self', p_event_id, p_registration_id, v_payload)
    on conflict (kind, object_key, recipient_id, channel) do nothing;
  elsif v_new then
    -- shortcut: a replayed fact is recognised by its in-app row; with the in-app channel turned off it would count twice.
    v_bucket := floor(extract(epoch from now()) / (p_digest_minutes * 60));
    insert into public.notification_outbox (kind, object_key, recipient_id, channel, audience, event_id, vars, next_attempt_at)
    values (p_kind, coalesce(p_event_id::text, '-') || ':' || v_bucket, p_profile, 'email', 'self', p_event_id,
            v_payload || jsonb_build_object('count', 1), to_timestamp((v_bucket + 1) * p_digest_minutes * 60))
    on conflict (kind, object_key, recipient_id, channel) do update
      set vars = public.notification_outbox.vars
                 || jsonb_build_object('count', coalesce((public.notification_outbox.vars ->> 'count')::integer, 1) + 1)
      where public.notification_outbox.status = 'queued';
  end if;
end $$;
revoke all on function private.notify(uuid, text, text, jsonb, boolean, uuid, uuid, integer) from public;
grant execute on function private.notify(uuid, text, text, jsonb, boolean, uuid, uuid, integer) to service_role;

-- The same entry point for the server (security events raised by the authentication routes). Service role only.
create function public.notify_profile(p_profile_id uuid, p_kind text, p_object_key text, p_payload jsonb default '{}'::jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_kind not in ('security.login', 'security.password_changed', 'security.mfa_enabled', 'security.mfa_disabled') then
    raise exception 'unknown_kind' using errcode = '22023';
  end if;
  perform private.notify(p_profile_id, p_kind, p_object_key, p_payload);
end $$;
revoke all on function public.notify_profile(uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.notify_profile(uuid, text, text, jsonb) to service_role;

-- Every active member of the event's organization holding one of the roles (event-scoped or organization-wide).
create function private.notify_event_staff(
  p_event_id uuid, p_roles public.app_role[], p_kind text, p_object_key text, p_payload jsonb, p_digest_minutes integer
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m record;
  v_name text;
begin
  select e.name into v_name from public.events e where e.id = p_event_id;
  for m in
    select distinct x.profile_id from public.members x join public.events e on e.id = p_event_id
     where x.organization_id = e.organization_id and (x.event_id = p_event_id or x.event_id is null)
       and x.role = any (p_roles) and (x.expires_at is null or x.expires_at > now())
  loop
    perform private.notify(m.profile_id, p_kind, p_object_key, coalesce(p_payload, '{}'::jsonb) || jsonb_build_object('event', v_name),
                           true, p_event_id, null, p_digest_minutes);
  end loop;
end $$;
revoke all on function private.notify_event_staff(uuid, public.app_role[], text, text, jsonb, integer) from public;
grant execute on function private.notify_event_staff(uuid, public.app_role[], text, text, jsonb, integer) to service_role;

-- Seats taken in a category crossing 80 % and 100 % of the quota: once per threshold.
create function private.notify_capacity(p_category_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.categories;
  v_taken integer;
  v_step integer;
begin
  select * into c from public.categories where id = p_category_id;
  if not found or c.quota <= 0 then
    return;
  end if;
  v_taken := private.category_taken(c.id);
  foreach v_step in array array[80, 100] loop
    if v_taken * 100 >= c.quota * v_step then
      perform private.notify_event_staff(c.event_id, array['event_manager']::public.app_role[], 'organizer.capacity',
        c.id::text || ':' || v_step, jsonb_build_object('category', c.label, 'percent', v_step), null);
    end if;
  end loop;
end $$;
revoke all on function private.notify_capacity(uuid) from public;

-- ---------------------------------------------------------------------
-- Participant path (P10): same rules, plus the preferences and the event name in the in-app row.
-- ---------------------------------------------------------------------
create or replace function private.queue_notification(
  p_kind text,
  p_object_key text,
  p_registration_id uuid,
  p_vars jsonb default '{}'::jsonb,
  p_channels text[] default array['sms']::text[],
  p_service boolean default true,
  p_in_app boolean default false
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r public.registrations;
  p public.participants;
  ev public.events;
  v_rcpt uuid;
  v_audience text;
  v_minor boolean;
  v_phone text;
  v_email text;
  v_common jsonb;
  v_channel text;
  v_n integer := 0;
  v_rows integer;
  v_skip text;
  v_why text;
  v_consent public.notification_preferences;
begin
  select * into r from public.registrations where id = p_registration_id;
  if not found then
    return 0;
  end if;
  select * into p from public.participants where id = r.participant_id;
  select * into ev from public.events where id = r.event_id;
  v_minor := private.is_minor(p.birth_date);

  -- RG-17: a message about a minor goes to the guardian, never to a number the child could hold.
  if v_minor then
    v_audience := 'guardian';
    select g.guardian_id into v_rcpt from public.guardian_links g
     where g.participant_id = p.id and g.status in ('verified', 'pending_verification')
     order by (g.status = 'verified') desc, g.created_at limit 1;
    if v_rcpt is null and p.profile_id is null then
      v_rcpt := p.account_id;
    end if;
  else
    v_rcpt := p.account_id;
    v_audience := case when p.profile_id is null then 'guardian' else 'self' end;
  end if;
  if v_rcpt is null then
    return 0;
  end if;

  select pr.phone, pr.email into v_phone, v_email from public.profiles pr where pr.id = v_rcpt;

  v_common := jsonb_build_object(
    'event', ev.name,
    'venue', ev.venue,
    'tz', ev.timezone,
    'starts_at', (select s.starts_at from public.event_sessions s where s.id = private.ticket_session_of(r.id)),
    'person', p.first_name,
    'for_other', p.profile_id is null,
    'amount', r.amount_fcfa
  );

  if not p_service then
    select * into v_consent from public.notification_preferences where profile_id = v_rcpt;
    if v_minor then
      v_skip := 'minor_data_rg15';
    elsif v_consent.promotional_consent_at is null
       or (v_consent.promotional_withdrawn_at is not null and v_consent.promotional_withdrawn_at >= v_consent.promotional_consent_at) then
      v_skip := 'no_consent';
    end if;
  end if;

  foreach v_channel in array p_channels loop
    v_why := coalesce(v_skip,
      case when v_channel = 'sms' and v_phone is null then 'no_phone'
           when v_channel = 'email' and v_email is null then 'no_email'
           when v_channel = 'email' and not private.notification_wants(v_rcpt, p_kind, 'email') then 'preference' end);
    insert into public.notification_outbox (kind, object_key, recipient_id, channel, audience, service, event_id, registration_id, vars,
                                            status, skipped_reason, closed_at)
    values (
      p_kind, p_object_key, v_rcpt, v_channel::public.notification_channel, v_audience, p_service, r.event_id, r.id,
      case when v_why is null then v_common || coalesce(p_vars, '{}'::jsonb) else '{}'::jsonb end,
      case when v_why is null then 'queued'::public.notification_status else 'skipped'::public.notification_status end,
      v_why,
      case when v_why is not null then now() end)
    on conflict (kind, object_key, recipient_id, channel) do nothing;
    get diagnostics v_rows = row_count;
    v_n := v_n + v_rows;
  end loop;

  -- The message stays readable in the account whatever happens to the SMS (identifiers and the event name only).
  if p_in_app and p_service and private.notification_wants(v_rcpt, p_kind, 'in_app') and not exists (
       select 1 from public.notifications n where n.profile_id = v_rcpt and n.kind = p_kind and n.payload ->> 'object' = p_object_key) then
    insert into public.notifications (profile_id, kind, payload)
    values (v_rcpt, p_kind, jsonb_strip_nulls(jsonb_build_object(
      'object', p_object_key, 'registration_id', r.id, 'event_id', r.event_id, 'event', ev.name,
      'reason', p_vars ->> 'reason', 'doc_type', p_vars ->> 'doc_type')));
  end if;
  return v_n;
end $$;

-- ---------------------------------------------------------------------
-- Business facts. Participant messages now also go by e-mail and in the account (catalog of lot E1).
-- ---------------------------------------------------------------------
create or replace function private.notify_on_registration_status() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.registrations;
begin
  select * into r from public.registrations where id = new.registration_id;
  if new.to_status in ('pending_payment', 'reserved_cash') then
    perform private.queue_notification('seat.reserved', new.id::text, new.registration_id,
      jsonb_build_object('until', r.reserved_until, 'cash', new.to_status = 'reserved_cash'),
      array['sms', 'email']::text[], true, true);
  elsif new.to_status = 'documents_review' then
    perform private.queue_notification('registration.received', new.id::text, new.registration_id, '{}'::jsonb,
      array['sms', 'email']::text[], true, true);
  elsif new.to_status = 'validated' then
    perform private.queue_notification('registration.validated', new.id::text, new.registration_id, '{}'::jsonb,
      array['sms', 'email']::text[], true, true);
  elsif new.to_status = 'rejected' then
    perform private.queue_notification('registration.rejected', new.id::text, new.registration_id,
      jsonb_build_object('reason', new.reason), array['email']::text[], true, true);
  end if;

  -- Organizer side: a new file (first step out of the draft), a file to check, the seats filling up.
  if coalesce(new.from_status, 'draft') = 'draft'
     and new.to_status in ('pending_payment', 'reserved_cash', 'paid', 'documents_review', 'validated') then
    perform private.notify_event_staff(r.event_id, array['event_manager']::public.app_role[], 'organizer.registration_new',
      r.id::text, '{}'::jsonb, 15);
  end if;
  if new.to_status = 'documents_review' then
    perform private.notify_event_staff(r.event_id, array['document_verifier', 'event_manager']::public.app_role[],
      'organizer.documents_pending', new.id::text, '{}'::jsonb, 15);
  end if;
  if new.to_status in ('pending_payment', 'reserved_cash', 'paid', 'documents_review', 'validated') then
    perform private.notify_capacity(r.category_id);
  end if;
  return new;
end $$;

create function private.notify_on_document_approved() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    perform private.queue_notification('documents.validated', new.id::text, new.registration_id,
      jsonb_build_object('doc_type', new.type), array['email']::text[], true, true);
  end if;
  return new;
end $$;
create trigger documents_approved_notify after update of status on public.documents
  for each row execute function private.notify_on_document_approved();

create function private.notify_on_event_published() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('public', 'private') and old.status = 'draft' then
    perform private.notify_event_staff(new.id, array['event_manager']::public.app_role[], 'organizer.event_published',
      new.id::text, '{}'::jsonb, null);
  end if;
  return new;
end $$;
create trigger events_published_notify after update of status on public.events
  for each row execute function private.notify_on_event_published();

-- Reminders (P10) also by e-mail and in the account; the count returned is now the number of files reminded. Organizer:
-- a file waiting for a check for more than 48 hours.
create or replace function public.notifications_queue_reminders(p_at timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_n integer := 0;
  v_kind text;
  v_missing text;
begin
  for r in
    select x.id, x.status, e.timezone,
           ((s.starts_at at time zone e.timezone)::date - (p_at at time zone e.timezone)::date) as days_left
      from public.registrations x
      join public.events e on e.id = x.event_id and e.status in ('public', 'private', 'closed')
      join public.event_sessions s on s.id = private.ticket_session_of(x.id)
     where x.status in ('pending_payment', 'paid', 'validated')
       and s.starts_at > p_at
       and extract(hour from (p_at at time zone e.timezone)) between 8 and 19
  loop
    v_kind := null;
    if r.status = 'validated' then
      if r.days_left between 0 and 1 then v_kind := 'reminder.j1'; end if;
    else
      if r.days_left between 2 and 3 then v_kind := 'reminder.j3';
      elsif r.days_left between 4 and 7 then v_kind := 'reminder.j7'; end if;
      v_missing := case when r.status = 'pending_payment' then 'payment' else 'documents' end;
    end if;
    if v_kind is not null and private.queue_notification(v_kind, r.id::text, r.id,
         case when v_kind = 'reminder.j1' then '{}'::jsonb else jsonb_build_object('missing', v_missing) end,
         array['sms', 'email']::text[], true, true) > 0 then
      v_n := v_n + 1;
    end if;
  end loop;

  for r in
    select x.id, x.event_id from public.registrations x
     where x.status = 'documents_review'
       and (select max(h.created_at) from public.registration_status_history h where h.registration_id = x.id) < p_at - interval '48 hours'
  loop
    perform private.notify_event_staff(r.event_id, array['document_verifier', 'event_manager']::public.app_role[],
      'organizer.registration_stale', r.id::text, '{}'::jsonb, 15);
  end loop;
  return v_n;
end $$;

-- After 5 attempts a message gives up ("dead": status failed, D-116) and leaves a line in audit_log.
create or replace function public.notifications_mark(p_id uuid, p_result text, p_error text default null)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  o public.notification_outbox;
  v_attempts integer;
  v_email text;
begin
  select * into o from public.notification_outbox where id = p_id for update;
  if not found or o.status <> 'queued' then
    return 'ignored';
  end if;
  if p_result = 'sent' then
    update public.notification_outbox set status = 'sent', sent_at = now(), closed_at = now(), vars = '{}'::jsonb,
           locked_until = null, error_code = null where id = o.id;
    return 'sent';
  elsif p_result = 'skipped' then
    update public.notification_outbox set status = 'skipped', skipped_reason = left(coalesce(p_error, 'skipped'), 60), closed_at = now(),
           vars = '{}'::jsonb, locked_until = null where id = o.id;
    return 'skipped';
  elsif p_result = 'deferred' then
    update public.notification_outbox set next_attempt_at = now() + interval '15 minutes', locked_until = null,
           error_code = left(coalesce(p_error, 'deferred'), 60) where id = o.id;
    return 'deferred';
  elsif p_result = 'retry' then
    v_attempts := o.attempts + 1;
    if v_attempts < 5 then
      update public.notification_outbox set attempts = v_attempts, next_attempt_at = now() + make_interval(mins => power(2, v_attempts)::integer),
             locked_until = null, error_code = left(coalesce(p_error, 'send_failed'), 60) where id = o.id;
      return 'retry';
    end if;
    if o.channel = 'sms' then
      select pr.email into v_email from public.profiles pr where pr.id = o.recipient_id;
      if v_email is not null then
        insert into public.notification_outbox (kind, object_key, recipient_id, channel, audience, service, event_id, registration_id, vars)
        values (o.kind, o.object_key, o.recipient_id, 'email', o.audience, o.service, o.event_id, o.registration_id, o.vars)
        on conflict (kind, object_key, recipient_id, channel) do nothing;
      end if;
    end if;
    update public.notification_outbox set status = 'failed', attempts = v_attempts, closed_at = now(), vars = '{}'::jsonb,
           locked_until = null, error_code = left(coalesce(p_error, 'send_failed'), 60) where id = o.id;
    perform private.write_audit('system', 'notification.dead', 'notification_outbox', o.id::text, null, null, null, null, null,
      jsonb_build_object('kind', o.kind, 'channel', o.channel, 'error', left(coalesce(p_error, 'send_failed'), 60)));
    if o.event_id is not null then
      perform private.notify_staff(o.event_id, array['communication', 'event_manager']::public.app_role[], 'notification.failed',
        jsonb_build_object('kind', o.kind, 'channel', o.channel));
    end if;
    return 'failed';
  end if;
  raise exception 'invalid_result' using errcode = '22023';
end $$;

-- New rows reach the open page at once (Realtime keeps the RLS of the table: each account only hears its own rows).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- The bell counts unread rows of one account.
create index notifications_unread_idx on public.notifications (profile_id, created_at desc) where read_at is null;
