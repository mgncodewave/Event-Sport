-- P10: SMS and e-mail notifications (M12, RG-15, RG-16, RG-17, SEC-02, SEC-27).
--
--   An outbox: a message is queued in the same transaction as the business fact that causes it (nothing is half done, a
--   replayed fact queues nothing twice: unique (kind, object, recipient, channel)). A worker (service role) claims the due
--   rows, renders the text from typed templates, sends through the provider and records the result. The table is also the
--   journal: kind, channel, status, times. It never holds a phone number or an address (read from the profile when the
--   message leaves) and the variables of a message are erased as soon as it is sent, failed or skipped.

create type public.notification_channel as enum ('sms', 'email');
create type public.notification_status as enum ('queued', 'sent', 'failed', 'skipped');

-- Promotional messages need a recorded consent and can be stopped in one gesture (RG-16). None is sent in the MVP; the
-- rule is already enforced where messages are queued.
create table public.notification_preferences (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  promotional_consent_at timestamptz,
  promotional_withdrawn_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind ~ '^[a-z][a-z0-9_.]{2,63}$'),
  -- What the message is about (a payment, a document, a status change, a reminder slot): the replay key.
  object_key text not null check (char_length(object_key) between 1 and 120),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  channel public.notification_channel not null,
  -- 'guardian': a parent or guardian (formal voice); 'self': the participant (informal voice).
  audience text not null check (audience in ('self', 'guardian')),
  service boolean not null default true,
  event_id uuid references public.events (id) on delete cascade,
  registration_id uuid references public.registrations (id) on delete set null,
  -- Values the text needs (event name, place, date, amount, reason code). Erased once the row is closed.
  vars jsonb not null default '{}'::jsonb,
  status public.notification_status not null default 'queued',
  attempts integer not null default 0 check (attempts between 0 and 20),
  next_attempt_at timestamptz not null default now(),
  locked_until timestamptz,
  error_code text check (error_code is null or char_length(error_code) <= 60),
  skipped_reason text check (skipped_reason is null or char_length(skipped_reason) <= 60),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  closed_at timestamptz
);
create unique index notification_outbox_once on public.notification_outbox (kind, object_key, recipient_id, channel);
create index notification_outbox_due on public.notification_outbox (next_attempt_at) where status = 'queued';
create index notification_outbox_event_idx on public.notification_outbox (event_id, created_at desc);

alter table public.notification_preferences enable row level security;
alter table public.notification_outbox enable row level security;
revoke all on public.notification_preferences, public.notification_outbox from anon, authenticated;
grant select on public.notification_preferences to authenticated;
create policy notification_preferences_own on public.notification_preferences for select to authenticated
  using (profile_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Queueing. One call per (message, file): works out who receives it (RG-17), the voice, the channels, and what a
-- promotional message needs (RG-15, RG-16). Returns how many rows were queued.
-- ---------------------------------------------------------------------
create function private.queue_notification(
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
      v_rcpt := p.account_id; -- a parent started the file for the child
    end if;
  else
    v_rcpt := p.account_id;
    v_audience := case when p.profile_id is null then 'guardian' else 'self' end;
  end if;
  if v_rcpt is null then
    return 0; -- a minor with no guardian: nobody can be written to (the file cannot exist without one in practice)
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
    insert into public.notification_outbox (kind, object_key, recipient_id, channel, audience, service, event_id, registration_id, vars,
                                            status, skipped_reason, closed_at)
    values (
      p_kind, p_object_key, v_rcpt, v_channel::public.notification_channel, v_audience, p_service, r.event_id, r.id,
      case when v_skip is null and not (v_channel = 'sms' and v_phone is null) and not (v_channel = 'email' and v_email is null)
           then v_common || coalesce(p_vars, '{}'::jsonb) else '{}'::jsonb end,
      case when v_skip is not null or (v_channel = 'sms' and v_phone is null) or (v_channel = 'email' and v_email is null)
           then 'skipped'::public.notification_status else 'queued'::public.notification_status end,
      coalesce(v_skip, case when v_channel = 'sms' and v_phone is null then 'no_phone'
                            when v_channel = 'email' and v_email is null then 'no_email' end),
      case when v_skip is not null or (v_channel = 'sms' and v_phone is null) or (v_channel = 'email' and v_email is null) then now() end)
    on conflict (kind, object_key, recipient_id, channel) do nothing;
    get diagnostics v_rows = row_count;
    v_n := v_n + v_rows;
  end loop;

  -- The message stays readable in the participant space whatever happens to the SMS (identifiers only).
  if p_in_app and p_service and not exists (
       select 1 from public.notifications n where n.profile_id = v_rcpt and n.kind = p_kind and n.payload ->> 'object' = p_object_key) then
    insert into public.notifications (profile_id, kind, payload)
    values (v_rcpt, p_kind, jsonb_build_object('object', p_object_key, 'registration_id', r.id));
  end if;
  return v_n;
end $$;
revoke all on function private.queue_notification(text, text, uuid, jsonb, text[], boolean, boolean) from public;
grant execute on function private.queue_notification(text, text, uuid, jsonb, text[], boolean, boolean) to service_role;

-- One message to every file of an event that still counts (change of place or time, cancellation).
create function private.queue_event_notification(p_event_id uuid, p_kind text, p_object_key text, p_vars jsonb, p_channels text[])
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_n integer := 0;
begin
  for r in
    select x.id from public.registrations x
     where x.event_id = p_event_id and x.status in ('pending_payment', 'reserved_cash', 'paid', 'documents_review', 'validated')
  loop
    v_n := v_n + private.queue_notification(p_kind, p_object_key, r.id, p_vars, p_channels, true, true);
  end loop;
  return v_n;
end $$;
revoke all on function private.queue_event_notification(uuid, text, text, jsonb, text[]) from public;
grant execute on function private.queue_event_notification(uuid, text, text, jsonb, text[]) to service_role;

-- ---------------------------------------------------------------------
-- Triggers: each business fact queues its message in its own transaction.
-- ---------------------------------------------------------------------
create function private.notify_on_registration_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.to_status in ('pending_payment', 'reserved_cash') then
    perform private.queue_notification('seat.reserved', new.id::text, new.registration_id,
      jsonb_build_object('until', (select r.reserved_until from public.registrations r where r.id = new.registration_id),
                         'cash', new.to_status = 'reserved_cash'),
      array['sms', 'email']::text[], true, true);
  elsif new.to_status = 'documents_review' then
    perform private.queue_notification('registration.received', new.id::text, new.registration_id, '{}'::jsonb,
      array['sms']::text[], true, true);
  elsif new.to_status = 'validated' then
    perform private.queue_notification('registration.validated', new.id::text, new.registration_id, '{}'::jsonb,
      array['sms', 'email']::text[], true, true);
  end if;
  return new;
end $$;
create trigger registration_status_notify after insert on public.registration_status_history
  for each row execute function private.notify_on_registration_status();

-- Payment facts already create an in-app row (notify_registration_owner): the same row queues the SMS and e-mail.
create function private.notify_on_payment_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_payment uuid;
  pay public.payments;
begin
  if new.kind not in ('payment.confirmed', 'payment.failed', 'payment.expired') then
    return new;
  end if;
  begin
    v_payment := (new.payload ->> 'payment_id')::uuid;
  exception when others then
    return new;
  end;
  select * into pay from public.payments where id = v_payment;
  if not found then
    return new;
  end if;
  perform private.queue_notification(new.kind, pay.id::text, pay.registration_id,
    jsonb_build_object('amount', pay.amount_fcfa),
    case when new.kind = 'payment.confirmed' then array['sms', 'email']::text[] else array['sms']::text[] end, true, false);
  return new;
end $$;
create trigger notifications_to_outbox after insert on public.notifications
  for each row execute function private.notify_on_payment_notification();

create function private.notify_on_document_refused() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'rejected' and old.status is distinct from 'rejected' then
    perform private.queue_notification('documents.refused', new.id::text, new.registration_id,
      jsonb_build_object('reason', new.rejection_code, 'doc_type', new.type),
      array['sms', 'email']::text[], true, true);
  end if;
  return new;
end $$;
create trigger documents_refused_notify after update of status on public.documents
  for each row execute function private.notify_on_document_refused();

create function private.notify_on_event_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    perform private.queue_event_notification(new.id, 'event.cancelled', new.id::text, '{}'::jsonb, array['sms', 'email']::text[]);
  elsif new.status in ('public', 'private', 'closed') and new.venue is distinct from old.venue and old.status <> 'draft' then
    perform private.queue_event_notification(new.id, 'event.changed', new.id::text || ':' || txid_current()::text,
      '{}'::jsonb, array['sms']::text[]);
  end if;
  return new;
end $$;
create trigger events_notify after update of status, venue on public.events
  for each row execute function private.notify_on_event_change();

create function private.notify_on_session_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_status public.event_status;
begin
  select e.status into v_status from public.events e where e.id = new.event_id;
  if new.starts_at is distinct from old.starts_at and v_status in ('public', 'private', 'closed') then
    perform private.queue_event_notification(new.event_id, 'event.changed', new.event_id::text || ':' || txid_current()::text,
      '{}'::jsonb, array['sms']::text[]);
  end if;
  return new;
end $$;
create trigger event_sessions_notify after update of starts_at on public.event_sessions
  for each row execute function private.notify_on_session_change();

-- ---------------------------------------------------------------------
-- Scheduled reminders, worked out by query (no timer per message). Day counts use the event's own time zone; nothing
-- leaves before 08:00 or after 19:59 there. The replay key makes each slot send once.
--   J-7 and J-3: files not finished (payment or documents missing);  J-1: validated files.
-- ---------------------------------------------------------------------
create function public.notifications_queue_reminders(p_at timestamptz default now()) returns integer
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
    if v_kind is not null then
      v_n := v_n + private.queue_notification(v_kind, r.id::text, r.id,
        case when v_kind = 'reminder.j1' then '{}'::jsonb else jsonb_build_object('missing', v_missing) end,
        array['sms']::text[], true, false);
    end if;
  end loop;
  return v_n;
end $$;
revoke all on function public.notifications_queue_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.notifications_queue_reminders(timestamptz) to service_role;

-- ---------------------------------------------------------------------
-- Worker side (service role only). Claim: the due rows, locked for 5 minutes, with the address read from the profile now.
-- ---------------------------------------------------------------------
create function public.notifications_claim(p_limit integer default 50)
returns table (
  id uuid, kind text, channel public.notification_channel, audience text, registration_id uuid, event_id uuid,
  vars jsonb, attempts integer, phone text, email text
)
language plpgsql security definer set search_path = '' as $$
declare
  c record;
  v_pref public.notification_preferences;
begin
  for c in
    select o.id from public.notification_outbox o
     where o.status = 'queued' and o.next_attempt_at <= now() and (o.locked_until is null or o.locked_until < now())
     order by o.next_attempt_at, o.created_at
     limit greatest(1, least(coalesce(p_limit, 50), 200))
     for update skip locked
  loop
    -- Consent can be withdrawn between queueing and sending (RG-16).
    if exists (select 1 from public.notification_outbox o where o.id = c.id and not o.service) then
      select * into v_pref from public.notification_preferences np
       where np.profile_id = (select o.recipient_id from public.notification_outbox o where o.id = c.id);
      if v_pref.promotional_consent_at is null
         or (v_pref.promotional_withdrawn_at is not null and v_pref.promotional_withdrawn_at >= v_pref.promotional_consent_at) then
        update public.notification_outbox o
           set status = 'skipped', skipped_reason = 'no_consent', vars = '{}'::jsonb, closed_at = now() where o.id = c.id;
        continue;
      end if;
    end if;
    update public.notification_outbox o set locked_until = now() + interval '5 minutes' where o.id = c.id;
    return query
      select o.id, o.kind, o.channel, o.audience, o.registration_id, o.event_id, o.vars, o.attempts, pr.phone, pr.email
        from public.notification_outbox o join public.profiles pr on pr.id = o.recipient_id
       where o.id = c.id;
  end loop;
end $$;
revoke all on function public.notifications_claim(integer) from public, anon, authenticated;
grant execute on function public.notifications_claim(integer) to service_role;

-- Result of one attempt. 'sent' and 'skipped' close the row and erase its variables. 'retry' waits longer each time
-- (2, 4, 8, 16 minutes) and after 5 attempts the row fails: an e-mail takes over if the person has one, the team is alerted.
-- 'deferred' (budget reached) waits without using an attempt.
create function public.notifications_mark(p_id uuid, p_result text, p_error text default null)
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
    if o.event_id is not null then
      perform private.notify_staff(o.event_id, array['communication', 'event_manager']::public.app_role[], 'notification.failed',
        jsonb_build_object('kind', o.kind, 'channel', o.channel));
    end if;
    return 'failed';
  end if;
  raise exception 'invalid_result' using errcode = '22023';
end $$;
revoke all on function public.notifications_mark(uuid, text, text) from public, anon, authenticated;
grant execute on function public.notifications_mark(uuid, text, text) to service_role;

-- Old closed rows go after 90 days; a message still waiting after 3 days is not worth sending any more.
create function public.notifications_housekeeping() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_n integer;
begin
  update public.notification_outbox set status = 'skipped', skipped_reason = 'stale', closed_at = now(), vars = '{}'::jsonb
   where status = 'queued' and created_at < now() - interval '3 days';
  delete from public.notification_outbox where closed_at < now() - interval '90 days';
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.notifications_housekeeping() from public, anon, authenticated;
grant execute on function public.notifications_housekeeping() to service_role;

-- ---------------------------------------------------------------------
-- Journal: kind, channel, status, times. No recipient, no content. Communication and admin roles only.
-- ---------------------------------------------------------------------
create function public.notification_journal(p_event_id uuid, p_limit integer default 200)
returns table (id uuid, kind text, channel public.notification_channel, status public.notification_status, attempts integer,
               created_at timestamptz, sent_at timestamptz, error_code text, skipped_reason text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.is_event_staff(p_event_id, array['communication']::public.app_role[]) or private.is_platform_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select o.id, o.kind, o.channel, o.status, o.attempts, o.created_at, o.sent_at, o.error_code, o.skipped_reason
      from public.notification_outbox o where o.event_id = p_event_id
     order by o.created_at desc limit greatest(1, least(coalesce(p_limit, 200), 500));
end $$;
revoke all on function public.notification_journal(uuid, integer) from public, anon;
grant execute on function public.notification_journal(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------
-- Promotional consent: given and withdrawn by the account itself, in one call each.
-- ---------------------------------------------------------------------
create function public.set_promotional_consent(p_granted boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  insert into public.notification_preferences (profile_id, promotional_consent_at, promotional_withdrawn_at)
  values (v_uid, case when p_granted then now() end, case when not p_granted then now() end)
  on conflict (profile_id) do update
    set promotional_consent_at = case when p_granted then now() else public.notification_preferences.promotional_consent_at end,
        promotional_withdrawn_at = case when p_granted then null else now() end,
        updated_at = now();
  perform private.write_audit('registrations', case when p_granted then 'promotions.consented' else 'promotions.withdrawn' end,
    'profile', v_uid::text);
end $$;
revoke all on function public.set_promotional_consent(boolean) from public, anon;
grant execute on function public.set_promotional_consent(boolean) to authenticated;
