-- X1 review of release R1 (docs/securite/REVUE_2026-12-04_R1.md), two medium findings on the verification of papers.
--
-- X1-03: a verifier could approve the papers (and the guardian link) of their OWN registration, or of a person they
--        act for. The human check that is meant to stop a forged paper was switched off for that one file (RG-14).
--        `private.document_reviewer` now refuses the account that created the file, the account that owns the
--        participant, the participant's own profile and any guardian of the participant. Every function that gates a
--        decision (`document_review_file`, `document_view_grant`, `review_document`) goes through it, so all three close.
-- X1-04: any signed-in account that knew a document id could write one `denied` row in `document_access_log` and one
--        in `audit_log` per call, without limit (both tables are append-only). A person with a role on the event keeps
--        one row per refusal (the signal to watch). Anyone else gets the first 10 refusals per hour logged, then ONE
--        aggregated row (flag `flood`) per hour and nothing more.

-- ---------------------------------------------------------------- X1-03
create or replace function private.document_reviewer(p_registration_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from public.registrations r
      join public.participants p on p.id = r.participant_id
     where r.id = p_registration_id
       -- Nobody decides on their own file, nor on one they act for (RG-14, separation of duties).
       and r.created_by is distinct from auth.uid()
       and p.account_id is distinct from auth.uid()
       and p.profile_id is distinct from auth.uid()
       and not private.can_act_for(p.id)
       and case when private.document_refusals(r.id) < 3
                then private.is_event_staff(r.event_id, array['document_verifier']::public.app_role[])
                else private.is_event_staff(r.event_id, array['event_manager']::public.app_role[]) end
  )
$$;

-- ---------------------------------------------------------------- X1-04
alter table public.document_access_log drop constraint document_access_log_flag_check;
alter table public.document_access_log add constraint document_access_log_flag_check
  check (flag is null or flag in ('out_of_hours', 'link_expired', 'link_invalid', 'link_mismatch', 'flood'));

create or replace function public.document_view_grant(p_document_id uuid, p_device text default null)
returns table (ok boolean, code text, storage_path text, content_type text, reviewer_name text, registration_id uuid, doc_type public.document_type)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  d public.documents;
  v_name text;
  v_views integer;
  v_flag text;
  v_org uuid;
  v_log boolean;
  v_aggregate boolean := false;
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
    -- Somebody with a role on this event: one row for every refusal, that is the signal the team watches.
    v_log := private.can_read_event(d.event_id);
    if not v_log then
      -- Anybody else: 10 rows per hour, then a single aggregated row, then nothing (X1-04).
      v_log := (select l.allowed from public.rate_limit_consume('document_denied_1h', v_uid::text, 10, 3600) l);
      if not v_log then
        v_aggregate := (select l.allowed from public.rate_limit_consume('document_denied_flood_1h', v_uid::text, 1, 3600) l);
      end if;
    end if;
    if v_log or v_aggregate then
      insert into public.document_access_log (document_id, registration_id, event_id, actor_id, action, flag, device)
      values (d.id, d.registration_id, d.event_id, v_uid, 'denied', case when v_aggregate then 'flood' end, left(p_device, 200));
      perform private.write_audit('security', case when v_aggregate then 'document.access_denied_flood' else 'document.access_denied' end,
        'document', d.id::text, null, null, v_org);
    end if;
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
