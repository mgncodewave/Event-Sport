-- =====================================================================
-- Event Sport · P06 Documents and age verification
-- A parent deposits the papers of a child from a phone, a verifier decides on a file in a couple of minutes, and no
-- document can leak or outlive the event by more than 30 days.
-- Nothing here is readable through the data API: the tables have no grant at all, every read and write goes through
-- the functions below (they check the caller, the event and the role), and the bucket has no storage policy: the
-- bytes only move through the server, with the service key, after those checks (SEC-10, SEC-11, SEC-31).
-- Decisions: D-074 to D-079 (docs/DECISIONS.md).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Private bucket. No policy on storage.objects for anon or authenticated: with row-level security on and no policy
-- nobody reads or writes through the API. The server uses signed upload addresses (short) and the service key.
-- A local stack started without the storage service has no storage tables yet: the bucket is then created by the
-- server on first use (src/server/documents/storage.ts), with the same settings.
-- ---------------------------------------------------------------------
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('documents', 'documents', false, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
    on conflict (id) do update
      set public = false, file_size_limit = 8388608,
          allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  end if;
end $$;

-- ---------------------------------------------------------------------
-- documents: one row per deposited file. `uploading` = the incoming object waits for the server checks; `pending` =
-- clean copy ready for a verifier; `approved` / `rejected` = decision (RG-14: a refusal always has a reason).
-- The decision stays after the file is deleted (M06-07): storage_path becomes null and deleted_at is set.
-- ---------------------------------------------------------------------
create type public.document_status as enum ('uploading', 'pending', 'approved', 'rejected');

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.registrations (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete restrict,
  type public.document_type not null,
  status public.document_status not null default 'uploading',
  storage_path text,
  -- Known only after the server read the file itself (signature, not the name or the header).
  content_type text check (content_type is null or content_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes integer check (size_bytes is null or size_bytes between 1 and 8388608),
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  -- clock_timestamp(): two deposits of the same transaction (a batch, a test) still have an order.
  created_at timestamptz not null default clock_timestamp(),
  verified_by uuid references public.profiles (id) on delete restrict,
  verified_at timestamptz,
  rejection_code text check (rejection_code is null or rejection_code in
    ('unreadable', 'wrong_document', 'name_mismatch', 'birth_date_mismatch', 'expired', 'signature_missing', 'incomplete', 'other')),
  rejection_comment text check (rejection_comment is null or char_length(rejection_comment) <= 300),
  -- End of the event + 30 days (SEC-31). A superseded or aborted file is due at once.
  delete_after timestamptz not null,
  deleted_at timestamptz,
  constraint documents_path_matches_deletion check ((deleted_at is null) = (storage_path is not null)),
  constraint documents_reason_matches_status check ((status = 'rejected') = (rejection_code is not null)),
  constraint documents_decision_has_actor check (status not in ('approved', 'rejected') or (verified_by is not null and verified_at is not null)),
  constraint documents_ready_has_facts check (status = 'uploading' or (content_type is not null and size_bytes is not null))
);
create unique index documents_storage_path_key on public.documents (storage_path) where storage_path is not null;
create index documents_registration_idx on public.documents (registration_id, type, created_at desc);
create index documents_event_status_idx on public.documents (event_id, status) where deleted_at is null;
create index documents_due_idx on public.documents (delete_after) where deleted_at is null;

-- ---------------------------------------------------------------------
-- document_access_log: who looked at what, and every refusal (SEC-11). Append-only; entries older than 12 months are
-- purged by the housekeeping function only.
-- ---------------------------------------------------------------------
create table public.document_access_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  document_id uuid references public.documents (id) on delete set null,
  registration_id uuid not null,
  event_id uuid not null,
  actor_id uuid not null,
  action text not null check (action in ('view', 'approve', 'reject', 'denied', 'quota_exceeded')),
  -- 'out_of_hours' = outside the service hours (06:00 to 22:00 in Libreville); 'link_*' = the signed link was refused.
  flag text check (flag is null or flag in ('out_of_hours', 'link_expired', 'link_invalid', 'link_mismatch')),
  device text check (device is null or char_length(device) <= 200)
);
create index document_access_log_actor_idx on public.document_access_log (actor_id, at desc);
create index document_access_log_event_idx on public.document_access_log (event_id, at desc);

create function private.document_access_log_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'document_access_log is append-only' using errcode = 'insufficient_privilege';
  end if;
  if tg_op = 'DELETE' and coalesce(current_setting('app.document_log_purge', true), 'off') <> 'on' then
    raise exception 'document_access_log is append-only' using errcode = 'insufficient_privilege';
  end if;
  return old;
end $$;
create trigger document_access_log_no_update before update or delete on public.document_access_log
  for each row execute function private.document_access_log_guard();

-- Report of every deletion run (T36).
create table public.document_purge_reports (
  id bigint generated always as identity primary key,
  ran_at timestamptz not null default now(),
  due integer not null check (due >= 0),
  deleted integer not null check (deleted >= 0),
  failed integer not null check (failed >= 0),
  oldest_due timestamptz
);

-- ---------------------------------------------------------------------
-- Rules kept in one place.
-- ---------------------------------------------------------------------
-- Hourly ceiling of documents a verifier may open (SEC-11).
create function private.document_view_quota() returns integer
language sql immutable set search_path = '' as $$ select 120 $$;

-- 06:00 to 22:00 in Libreville (UTC+1, no daylight saving): outside, a view is flagged.
create function private.is_service_hours(p_at timestamptz default now()) returns boolean
language sql immutable set search_path = '' as $$
  select extract(hour from p_at at time zone 'Africa/Libreville') between 6 and 21
$$;

-- Event end + 30 days (SEC-31, M06-07).
create function private.documents_delete_after(p_event_id uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select coalesce((select max(s.ends_at) from public.event_sessions s where s.event_id = p_event_id), now()) + interval '30 days'
$$;

-- When the dates of an event move, the deletion date of its files follows (a file already due stays due).
create function private.documents_follow_sessions() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_event uuid := coalesce(new.event_id, old.event_id);
begin
  update public.documents
     set delete_after = private.documents_delete_after(v_event)
   where event_id = v_event and deleted_at is null and delete_after > now();
  return null;
end $$;
create trigger event_sessions_documents_follow after insert or update or delete on public.event_sessions
  for each row execute function private.documents_follow_sessions();

-- Types of papers asked of this file: the category's list, parental authorization only for a minor.
create function private.required_document_types(p_registration_id uuid) returns setof public.document_type
language sql stable security definer set search_path = '' as $$
  select d.type
  from public.registrations r
  join public.participants p on p.id = r.participant_id
  join public.required_documents d on d.category_id = r.category_id and d.event_id = r.event_id
  where r.id = p_registration_id
    and (d.applies_to = 'all' or private.is_minor(p.birth_date))
$$;

-- The latest deposit of each type that went through the checks.
create function private.current_documents(p_registration_id uuid)
returns table (id uuid, type public.document_type, status public.document_status, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select distinct on (d.type) d.id, d.type, d.status, d.created_at
  from public.documents d
  where d.registration_id = p_registration_id and d.status <> 'uploading'
  order by d.type, d.created_at desc
$$;

create function private.document_refusals(p_registration_id uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.documents d where d.registration_id = p_registration_id and d.status = 'rejected'
$$;

-- Every asked type has a current document in one of the given statuses (vacuously true when nothing is asked).
create function private.documents_in_state(p_registration_id uuid, p_statuses public.document_status[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from private.required_document_types(p_registration_id) as t(type)
    where not exists (
      select 1 from private.current_documents(p_registration_id) c
      where c.type = t.type and c.status = any (p_statuses)
    )
  )
$$;

-- Who decides on a file: the verifiers of the event, and after three refusals only a manager (RG-14).
create function private.document_reviewer(p_registration_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.registrations r
    where r.id = p_registration_id
      and case when private.document_refusals(r.id) < 3
               then private.is_event_staff(r.event_id, array['document_verifier']::public.app_role[])
               else private.is_event_staff(r.event_id, array['event_manager']::public.app_role[]) end
  )
$$;

-- Moves the file along after something changed (a deposit, a decision, later a payment). The one place that knows
-- the order: paid -> documents_review -> validated, and rejected -> documents_review once everything is replaced.
create function private.docs_advance(p_registration_id uuid) returns public.registration_status
language plpgsql security definer set search_path = '' as $$
declare
  r public.registrations;
begin
  select * into r from public.registrations where id = p_registration_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if r.status = 'paid' then
    if not exists (select 1 from private.required_document_types(r.id)) then
      perform private.transition_registration(r.id, 'validated', 'no_document_required');
    elsif private.documents_in_state(r.id, array['pending', 'approved']::public.document_status[]) then
      perform private.transition_registration(r.id, 'documents_review', 'documents_submitted');
    end if;
  elsif r.status = 'rejected' then
    if private.documents_in_state(r.id, array['pending', 'approved']::public.document_status[]) then
      perform private.transition_registration(r.id, 'documents_review', 'documents_resubmitted');
    end if;
  elsif r.status = 'documents_review' then
    if private.documents_in_state(r.id, array['approved']::public.document_status[]) then
      perform private.transition_registration(r.id, 'validated', 'documents_approved');
    end if;
  end if;
  select status into r.status from public.registrations where id = p_registration_id;
  return r.status;
end $$;
revoke all on function private.docs_advance(uuid) from public;
grant execute on function private.docs_advance(uuid) to service_role;

-- ---------------------------------------------------------------------
-- Deposit, step 1 (as the signed-in parent): checks the file, the limits and the type, and reserves the incoming
-- path. Nothing about the content is trusted yet: that is step 2, on the server.
-- ---------------------------------------------------------------------
create function public.start_document_upload(
  p_registration_id uuid,
  p_type public.document_type,
  p_claimed_content_type text,
  p_claimed_size_bytes integer
) returns table (document_id uuid, upload_path text)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r public.registrations;
  v_id uuid := gen_random_uuid();
  v_live integer;
  v_path text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into r from public.registrations where id = p_registration_id for update;
  if not found or not (r.created_by = v_uid or private.can_act_for(r.participant_id)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if r.status not in ('draft', 'pending_payment', 'reserved_cash', 'expired', 'paid', 'documents_review', 'rejected') then
    raise exception 'status_invalid' using errcode = 'P0001';
  end if;
  if not exists (select 1 from private.required_document_types(r.id) as t(type) where t.type = p_type) then
    raise exception 'document_not_required' using errcode = 'P0001';
  end if;
  if p_claimed_content_type is null
     or p_claimed_content_type not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf') then
    raise exception 'unsupported_type' using errcode = 'P0001';
  end if;
  if p_claimed_size_bytes is null or p_claimed_size_bytes < 1 or p_claimed_size_bytes > 8388608 then
    raise exception 'file_too_large' using errcode = 'P0001';
  end if;
  if exists (select 1 from private.current_documents(r.id) c where c.type = p_type and c.status = 'approved') then
    raise exception 'already_approved' using errcode = 'P0001';
  end if;
  -- 10 files per file; an upload that never finished stops counting after 15 minutes.
  select count(*) into v_live from public.documents d
   where d.registration_id = r.id and d.deleted_at is null and d.delete_after > now()
     and (d.status <> 'uploading' or d.created_at > now() - interval '15 minutes');
  if v_live >= 10 then
    raise exception 'too_many_files' using errcode = 'P0001';
  end if;
  if not (select l.allowed from public.rate_limit_consume('document_upload_1h', v_uid::text, 30, 3600) l) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  v_path := v_uid::text || '/' || r.id::text || '/' || v_id::text || '.part';
  insert into public.documents (id, registration_id, event_id, type, status, storage_path, uploaded_by, delete_after)
  values (v_id, r.id, r.event_id, p_type, 'uploading', v_path, v_uid, private.documents_delete_after(r.event_id));
  return query select v_id, v_path;
end $$;
revoke all on function public.start_document_upload(uuid, public.document_type, text, integer) from public, anon;
grant execute on function public.start_document_upload(uuid, public.document_type, text, integer) to authenticated;

-- Step 2 reads the deposit back as the same account before the server touches the file.
create function public.document_upload_info(p_document_id uuid)
returns table (document_id uuid, registration_id uuid, type public.document_type, status public.document_status, storage_path text)
language sql stable security definer set search_path = '' as $$
  select d.id, d.registration_id, d.type, d.status, d.storage_path
  from public.documents d
  where d.id = p_document_id and d.uploaded_by = auth.uid()
$$;
revoke all on function public.document_upload_info(uuid) from public, anon;
grant execute on function public.document_upload_info(uuid) to authenticated;

-- Step 3 (service key only): the server read the incoming file, checked it, wrote the clean copy and now declares it.
-- The path and the type are checked again here so that even a bug upstream cannot attach another person's file.
create function public.finalize_document_upload(
  p_document_id uuid,
  p_actor_id uuid,
  p_final_path text,
  p_content_type text,
  p_size_bytes integer
) returns public.registration_status
language plpgsql security definer set search_path = '' as $$
declare
  d public.documents;
  v_org uuid;
  v_status public.registration_status;
begin
  select * into d from public.documents where id = p_document_id for update;
  if not found or d.uploaded_by <> p_actor_id then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if d.status <> 'uploading' then
    -- Called twice (a retry after a lost answer): same result, nothing changes.
    if d.storage_path = p_final_path then
      return (select r.status from public.registrations r where r.id = d.registration_id);
    end if;
    raise exception 'already_finalized' using errcode = 'P0001';
  end if;
  if p_final_path !~ ('^' || d.uploaded_by::text || '/' || d.registration_id::text || '/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$') then
    raise exception 'invalid_path' using errcode = 'P0001';
  end if;
  if p_content_type not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf') then
    raise exception 'unsupported_type' using errcode = 'P0001';
  end if;
  -- A new deposit replaces the pending or refused ones of the same type: they are due for deletion at once.
  update public.documents
     set delete_after = least(delete_after, now())
   where registration_id = d.registration_id and type = d.type and id <> d.id
     and status in ('pending', 'rejected') and deleted_at is null;
  update public.documents
     set status = 'pending', storage_path = p_final_path, content_type = p_content_type, size_bytes = p_size_bytes
   where id = d.id;
  select e.organization_id into v_org from public.events e where e.id = d.event_id;
  perform private.write_audit('documents', 'document.uploaded', 'document', d.id::text, null,
    jsonb_build_object('type', d.type), v_org, p_actor_id);
  v_status := private.docs_advance(d.registration_id);
  return v_status;
end $$;
revoke all on function public.finalize_document_upload(uuid, uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.finalize_document_upload(uuid, uuid, text, text, integer) to service_role;

-- The checks refused the file: the row goes away with the incoming object (the server removes the object).
create function public.discard_document_upload(p_document_id uuid, p_actor_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  d public.documents;
begin
  select * into d from public.documents where id = p_document_id for update;
  if not found or d.uploaded_by <> p_actor_id or d.status <> 'uploading' then
    return null;
  end if;
  delete from public.documents where id = d.id;
  return d.storage_path;
end $$;
revoke all on function public.discard_document_upload(uuid, uuid) from public, anon, authenticated;
grant execute on function public.discard_document_upload(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------
-- What the parent sees: each asked type with the state of its latest deposit (never the file itself).
-- ---------------------------------------------------------------------
create function public.registration_documents(p_registration_id uuid)
returns table (
  type public.document_type, document_id uuid, status public.document_status,
  rejection_code text, rejection_comment text, uploaded_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select t.type, d.id, d.status, d.rejection_code, d.rejection_comment, d.created_at
  from public.registrations r
  cross join lateral private.required_document_types(r.id) as t(type)
  left join lateral (
    select x.* from public.documents x
    where x.registration_id = r.id and x.type = t.type and x.status <> 'uploading'
    order by x.created_at desc limit 1
  ) d on true
  where r.id = p_registration_id
    and auth.uid() is not null
    and (r.created_by = auth.uid() or private.can_act_for(r.participant_id))
  order by t.type
$$;
revoke all on function public.registration_documents(uuid) from public, anon;
grant execute on function public.registration_documents(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Verifier side. Every function checks the role of the caller for THIS event and the second factor (is_event_staff
-- requires it). A caller without the role gets 'forbidden', never an empty list that looks like "nothing to do".
-- ---------------------------------------------------------------------
create function public.document_review_queue(p_event_id uuid)
returns table (
  registration_id uuid, participant_name text, category_label text, is_minor boolean, age_at_reference integer,
  pending_count integer, refusals integer, waiting_since timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_verifier boolean := private.is_event_staff(p_event_id, array['document_verifier']::public.app_role[]);
  v_manager boolean := private.is_event_staff(p_event_id, array['event_manager']::public.app_role[]);
begin
  if not (v_verifier or v_manager) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  select r.id, p.first_name || ' ' || p.last_name, c.label, private.is_minor(p.birth_date), r.age_at_reference,
         (select count(*)::integer from public.documents d where d.registration_id = r.id and d.status = 'pending' and d.deleted_at is null),
         private.document_refusals(r.id),
         (select min(d.created_at) from public.documents d where d.registration_id = r.id and d.status = 'pending' and d.deleted_at is null)
  from public.registrations r
  join public.participants p on p.id = r.participant_id
  join public.categories c on c.id = r.category_id
  where r.event_id = p_event_id
    and r.status in ('documents_review', 'rejected')
    and exists (select 1 from public.documents d where d.registration_id = r.id and d.status = 'pending' and d.deleted_at is null)
    and ((private.document_refusals(r.id) < 3 and v_verifier) or (private.document_refusals(r.id) >= 3 and v_manager))
  order by 8 asc, r.id;
end $$;
revoke all on function public.document_review_queue(uuid) from public, anon;
grant execute on function public.document_review_queue(uuid) to authenticated;

-- One file with what the person declared, to compare with the papers (M06-04), and the state of each deposit.
create function public.document_review_file(p_registration_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r public.registrations;
  p public.participants;
  c public.categories;
  e public.events;
  v_guardian jsonb;
  v_docs jsonb;
begin
  select * into r from public.registrations where id = p_registration_id;
  if not found or not private.document_reviewer(r.id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into e from public.events where id = r.event_id;
  select * into p from public.participants where id = r.participant_id;
  select * into c from public.categories where id = r.category_id;
  select jsonb_build_object('name', gp.first_name || ' ' || gp.last_name, 'relationship', g.relationship, 'status', g.status)
    into v_guardian
    from public.guardian_links g join public.profiles gp on gp.id = g.guardian_id
   where g.participant_id = p.id and g.guardian_id = r.created_by and g.status in ('pending_verification', 'verified')
   limit 1;
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', d.id, 'type', d.type, 'status', d.status, 'uploaded_at', d.created_at,
           'content_type', d.content_type, 'rejection_code', d.rejection_code, 'rejection_comment', d.rejection_comment
         ) order by d.type), '[]'::jsonb)
    into v_docs
    from private.current_documents(r.id) cd
    join public.documents d on d.id = cd.id and d.deleted_at is null;
  return jsonb_build_object(
    'registration_id', r.id,
    'status', r.status,
    'participant', jsonb_build_object(
      'first_name', p.first_name, 'last_name', p.last_name, 'birth_date', p.birth_date,
      'is_minor', private.is_minor(p.birth_date), 'age_at_reference', r.age_at_reference),
    'category', jsonb_build_object('label', c.label, 'age_min', c.age_min, 'age_max', c.age_max),
    -- What the event uses to turn a birth date into an age, so the screen can test the date read on a paper.
    'age_rule', jsonb_build_object(
      'reference_date', private.reference_date(e.age_reference_mode, private.event_first_day(e.id)),
      'calculation', e.age_calculation),
    'guardian', v_guardian,
    'required_types', coalesce((select jsonb_agg(t.type order by t.type) from private.required_document_types(r.id) as t(type)), '[]'::jsonb),
    'documents', v_docs,
    'refusals', private.document_refusals(r.id),
    'escalated', private.document_refusals(r.id) >= 3
  );
end $$;
revoke all on function public.document_review_file(uuid) from public, anon;
grant execute on function public.document_review_file(uuid) to authenticated;

-- Opening a document. The server calls this as the verifier, then reads the bytes with the service key. Refusals are
-- RETURNED (not raised) so that the log entry survives; the caller turns the code into a refusal (T14).
create function public.document_view_grant(p_document_id uuid, p_device text default null)
returns table (ok boolean, code text, storage_path text, content_type text, reviewer_name text, registration_id uuid, doc_type public.document_type)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  d public.documents;
  v_name text;
  v_views integer;
  v_flag text;
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into d from public.documents x where x.id = p_document_id;
  if not found or d.deleted_at is not null or d.storage_path is null or d.status = 'uploading' then
    return query select false, 'NOT_FOUND'::text, null::text, null::text, null::text, null::uuid, null::public.document_type;
    return;
  end if;
  select e.organization_id into v_org from public.events e where e.id = d.event_id;
  if not private.document_reviewer(d.registration_id) then
    insert into public.document_access_log (document_id, registration_id, event_id, actor_id, action, device)
    values (d.id, d.registration_id, d.event_id, v_uid, 'denied', left(p_device, 200));
    perform private.write_audit('security', 'document.access_denied', 'document', d.id::text, null, null, v_org);
    return query select false, 'FORBIDDEN'::text, null::text, null::text, null::text, null::uuid, null::public.document_type;
    return;
  end if;
  select count(*)::integer into v_views from public.document_access_log l
   where l.actor_id = v_uid and l.action = 'view' and l.at > now() - interval '1 hour';
  if v_views >= private.document_view_quota() then
    insert into public.document_access_log (document_id, registration_id, event_id, actor_id, action, device)
    values (d.id, d.registration_id, d.event_id, v_uid, 'quota_exceeded', left(p_device, 200));
    perform private.write_audit('security', 'document.quota_exceeded', 'document', d.id::text, null,
      jsonb_build_object('views_last_hour', v_views), v_org);
    return query select false, 'QUOTA'::text, null::text, null::text, null::text, null::uuid, null::public.document_type;
    return;
  end if;
  v_flag := case when private.is_service_hours() then null else 'out_of_hours' end;
  insert into public.document_access_log (document_id, registration_id, event_id, actor_id, action, flag, device)
  values (d.id, d.registration_id, d.event_id, v_uid, 'view', v_flag, left(p_device, 200));
  if v_flag is not null then
    perform private.write_audit('security', 'document.view_out_of_hours', 'document', d.id::text, null, null, v_org);
  end if;
  select coalesce(nullif(trim(coalesce(pr.first_name, '') || ' ' || coalesce(pr.last_name, '')), ''), 'Vérificateur')
    into v_name from public.profiles pr where pr.id = v_uid;
  return query select true, 'OK'::text, d.storage_path, d.content_type, v_name, d.registration_id, d.type;
end $$;
revoke all on function public.document_view_grant(uuid, text) from public, anon;
grant execute on function public.document_view_grant(uuid, text) to authenticated;

-- A signed link that did not hold (expired, altered, made for someone else or another document) is a refusal too
-- (T14): the server tells the database, which writes it down. Nothing is learned about the file from the answer.
create function public.log_document_link_refused(p_document_id uuid, p_actor_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d public.documents;
  v_org uuid;
begin
  if p_reason not in ('link_expired', 'link_invalid', 'link_mismatch') then
    raise exception 'invalid_reason' using errcode = 'P0001';
  end if;
  select * into d from public.documents where id = p_document_id;
  if not found then
    return;
  end if;
  select e.organization_id into v_org from public.events e where e.id = d.event_id;
  insert into public.document_access_log (document_id, registration_id, event_id, actor_id, action, flag)
  values (d.id, d.registration_id, d.event_id, p_actor_id, 'denied', p_reason);
  perform private.write_audit('security', 'document.link_refused', 'document', d.id::text, null,
    jsonb_build_object('reason', p_reason), v_org, p_actor_id);
end $$;
revoke all on function public.log_document_link_refused(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.log_document_link_refused(uuid, uuid, text) to service_role;

-- A decision on one deposit. Approving the last asked paper validates the file; one refusal sends it back to the
-- parent (seat kept, D-065); the third refusal passes the file to a manager (RG-14). A filiation paper of a minor can
-- confirm the parent link at the same time (doc 09 §6.4).
create function public.review_document(
  p_document_id uuid,
  p_decision text,
  p_reason_code text default null,
  p_comment text default null,
  p_confirm_guardian boolean default false,
  p_device text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  d public.documents;
  r public.registrations;
  v_org uuid;
  v_status public.registration_status;
  v_refusals integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_decision not in ('approve', 'reject') then
    raise exception 'invalid_decision' using errcode = 'P0001';
  end if;
  select * into d from public.documents where id = p_document_id for update;
  if not found or d.deleted_at is not null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into r from public.registrations where id = d.registration_id for update;
  if not private.document_reviewer(r.id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if d.status <> 'pending' or r.status not in ('documents_review', 'rejected') then
    raise exception 'not_reviewable' using errcode = 'P0001';
  end if;
  select e.organization_id into v_org from public.events e where e.id = r.event_id;

  if p_decision = 'reject' then
    if p_reason_code is null then
      raise exception 'reason_required' using errcode = 'P0001';
    end if;
    update public.documents
       set status = 'rejected', rejection_code = p_reason_code, rejection_comment = nullif(trim(p_comment), ''),
           verified_by = v_uid, verified_at = now()
     where id = d.id;
    insert into public.document_access_log (document_id, registration_id, event_id, actor_id, action, device)
    values (d.id, r.id, r.event_id, v_uid, 'reject', left(p_device, 200));
    if r.status = 'documents_review' then
      perform private.transition_registration(r.id, 'rejected', 'documents_rejected');
    end if;
    perform private.write_audit('documents', 'document.rejected', 'document', d.id::text, null,
      jsonb_build_object('type', d.type, 'reason', p_reason_code), v_org);
    v_status := 'rejected';
  else
    if p_confirm_guardian then
      if d.type <> 'identity' or not exists (
           select 1 from public.participants p where p.id = r.participant_id and private.is_minor(p.birth_date)) then
        raise exception 'guardian_confirm_not_applicable' using errcode = 'P0001';
      end if;
      update public.guardian_links
         set status = 'verified', verified_by = v_uid, verified_at = now()
       where participant_id = r.participant_id and guardian_id = r.created_by and status = 'pending_verification';
      perform private.write_audit('roles', 'guardian_link.verified', 'participant', r.participant_id::text, null, null, v_org);
    end if;
    update public.documents
       set status = 'approved', verified_by = v_uid, verified_at = now()
     where id = d.id;
    insert into public.document_access_log (document_id, registration_id, event_id, actor_id, action, device)
    values (d.id, r.id, r.event_id, v_uid, 'approve', left(p_device, 200));
    perform private.write_audit('documents', 'document.approved', 'document', d.id::text, null,
      jsonb_build_object('type', d.type), v_org);
    v_status := private.docs_advance(r.id);
  end if;
  v_refusals := private.document_refusals(r.id);
  return jsonb_build_object('registration_status', v_status, 'refusals', v_refusals, 'escalated', v_refusals >= 3);
end $$;
revoke all on function public.review_document(uuid, text, text, text, boolean, text) from public, anon;
grant execute on function public.review_document(uuid, text, text, text, boolean, text) to authenticated;

-- ---------------------------------------------------------------------
-- Deletion (SEC-31, T36) and housekeeping, called by the scheduled job with the service key.
-- ---------------------------------------------------------------------
-- Files whose time has come, with an aborted upload (never finished after 2 hours) counted as due.
create function public.documents_due_for_deletion(p_limit integer default 200)
returns table (id uuid, storage_path text, delete_after timestamptz)
language sql security definer set search_path = '' as $$
  select d.id, d.storage_path, d.delete_after
  from public.documents d
  where d.deleted_at is null
    and (d.delete_after <= now() or (d.status = 'uploading' and d.created_at < now() - interval '2 hours'))
  order by d.delete_after
  limit greatest(p_limit, 1)
$$;
revoke all on function public.documents_due_for_deletion(integer) from public, anon, authenticated;
grant execute on function public.documents_due_for_deletion(integer) to service_role;

-- Once the objects are removed from the bucket. An aborted upload leaves no row; a decided file keeps its decision.
create function public.mark_documents_deleted(p_ids uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  delete from public.documents where id = any (p_ids) and status = 'uploading';
  update public.documents set deleted_at = now(), storage_path = null
   where id = any (p_ids) and deleted_at is null and status <> 'uploading';
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function public.mark_documents_deleted(uuid[]) from public, anon, authenticated;
grant execute on function public.mark_documents_deleted(uuid[]) to service_role;

create function public.record_documents_purge(p_due integer, p_deleted integer, p_failed integer, p_oldest_due timestamptz)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
begin
  insert into public.document_purge_reports (due, deleted, failed, oldest_due)
  values (p_due, p_deleted, p_failed, p_oldest_due) returning id into v_id;
  perform private.write_audit('documents', 'document.purge_run', 'document_purge_report', v_id::text, null,
    jsonb_build_object('due', p_due, 'deleted', p_deleted, 'failed', p_failed));
  return v_id;
end $$;
revoke all on function public.record_documents_purge(integer, integer, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.record_documents_purge(integer, integer, integer, timestamptz) to service_role;

-- Consultation log older than 12 months (doc 09 §10.2).
create function public.documents_housekeeping() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  perform set_config('app.document_log_purge', 'on', true);
  delete from public.document_access_log where at < now() - interval '12 months';
  get diagnostics v_count = row_count;
  perform set_config('app.document_log_purge', 'off', true);
  return v_count;
end $$;
revoke all on function public.documents_housekeeping() from public, anon, authenticated;
grant execute on function public.documents_housekeeping() to service_role;

-- ---------------------------------------------------------------------
-- Row-level security: on everywhere, and no grant to the data API roles at all. The log and the reports are read
-- by platform admins (second factor), the rest of the console reads them with the dashboard (P11).
-- ---------------------------------------------------------------------
alter table public.documents enable row level security;
alter table public.document_access_log enable row level security;
alter table public.document_purge_reports enable row level security;
revoke all on public.documents, public.document_access_log, public.document_purge_reports from anon, authenticated;

grant select on public.document_access_log, public.document_purge_reports to authenticated;
create policy document_access_log_select_admin on public.document_access_log for select to authenticated
  using ((select private.is_platform_admin()));
create policy document_purge_reports_select_admin on public.document_purge_reports for select to authenticated
  using ((select private.is_platform_admin()));
