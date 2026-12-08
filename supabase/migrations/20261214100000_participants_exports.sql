-- P11 (part 2): participants list (S16, numbers masked), pseudonymised statistics, and the audited export gate (SEC-12, T15).
--
--   participants_list: the manager reads names, category, status and a masked phone; the number is never returned whole.
--   participants_statistics: counts only, by category / status / sex / age band; a group smaller than 3 is merged into "autres"
--     so nobody can be picked out of a small cell. No name, no phone, no identifier.
--   log_export: every export leaves a trace before the file is served, per type and role; a big export (500 rows and more) or the
--     third one of the hour raises an alert to the platform admins.

create function private.mask_phone(p_phone text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_phone is null then null
    when p_phone like '+241%' then '+241 ' || substr(p_phone, 5, 2) || ' •• •• ' || right(p_phone, 2)
    else '+' || substr(p_phone, 2, 2) || ' •• •• ' || right(p_phone, 2)
  end
$$;

create function public.participants_list(
  p_event_id uuid, p_search text default null, p_category_id uuid default null, p_status public.registration_status default null,
  p_limit integer default 50, p_offset integer default 0
) returns table (
  registration_id uuid, ref text, last_name text, first_name text, age integer, sex public.sex, category text, status public.registration_status,
  phone_masked text, total bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_search text := nullif(trim(coalesce(p_search, '')), '');
begin
  if not private.can_manage_event(p_event_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select r.id, 'INS-' || upper(left(replace(r.id::text, '-', ''), 8)), p.last_name, p.first_name, r.age_at_reference, p.sex, c.label, r.status,
           private.mask_phone(pr.phone), count(*) over ()
      from public.registrations r
      join public.participants p on p.id = r.participant_id
      join public.categories c on c.id = r.category_id
      left join public.profiles pr on pr.id = p.account_id
     where r.event_id = p_event_id and r.status <> 'draft'
       and (p_category_id is null or r.category_id = p_category_id)
       and (p_status is null or r.status = p_status)
       and (v_search is null
            or p.last_name ilike '%' || v_search || '%' or p.first_name ilike '%' || v_search || '%'
            or ('INS-' || upper(left(replace(r.id::text, '-', ''), 8))) ilike '%' || v_search || '%')
     order by p.last_name, p.first_name, r.created_at
     limit greatest(1, least(coalesce(p_limit, 50), 500)) offset greatest(coalesce(p_offset, 0), 0);
end $$;
revoke all on function public.participants_list(uuid, text, uuid, public.registration_status, integer, integer) from public, anon;
grant execute on function public.participants_list(uuid, text, uuid, public.registration_status, integer, integer) to authenticated;

create function public.participants_statistics(p_event_id uuid)
returns table (category text, status public.registration_status, sex text, age_band text, n bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.can_manage_event(p_event_id)
          or private.is_event_staff(p_event_id, array['communication']::public.app_role[])) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    with base as (
      select c.label as cat, r.status as st, p.sex::text as sx,
             case when r.age_at_reference < 12 then '< 12' when r.age_at_reference < 18 then '12-17'
                  when r.age_at_reference < 35 then '18-34' when r.age_at_reference < 50 then '35-49' else '50 et +' end as band
        from public.registrations r
        join public.participants p on p.id = r.participant_id
        join public.categories c on c.id = r.category_id
       where r.event_id = p_event_id and r.status <> 'draft'),
    grouped as (select cat, st, sx, band, count(*) as k from base group by 1, 2, 3, 4)
    select g.cat, g.st, g.sx, g.band, g.k from grouped g where g.k >= 3
    union all
    select 'autres', null::public.registration_status, '-', '-', coalesce(sum(g.k), 0)::bigint from grouped g where g.k < 3 having coalesce(sum(g.k), 0) > 0;
end $$;
revoke all on function public.participants_statistics(uuid) from public, anon;
grant execute on function public.participants_statistics(uuid) to authenticated;

-- The gate every export passes before its file leaves. Types and who may export them (doc 09 §8.4):
--   participants, attendance: the manager of the event; statistics: manager or communication.
-- (The payments export has its own gate, Finance only: log_payments_export.)
create function public.log_export(p_event_id uuid, p_type text, p_rows integer)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
  v_recent integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_type not in ('participants', 'attendance', 'statistics') then
    raise exception 'invalid_type' using errcode = '22023';
  end if;
  if p_rows is null or p_rows < 0 then
    raise exception 'invalid_rows' using errcode = '22023';
  end if;
  if not (private.can_manage_event(p_event_id)
          or (p_type = 'statistics' and private.is_event_staff(p_event_id, array['communication']::public.app_role[]))) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select e.organization_id into v_org from public.events e where e.id = p_event_id;
  perform private.write_audit('exports', p_type || '.exported', 'event', p_event_id::text, null, jsonb_build_object('rows', p_rows), v_org);

  select count(*) into v_recent from public.audit_log a
   where a.actor_id = v_uid and a.category = 'exports' and a.action like '%.exported' and a.at > now() - interval '1 hour';
  if p_rows >= 500 or v_recent >= 3 then
    perform private.write_audit('exports', 'export.alert', 'event', p_event_id::text, null,
      jsonb_build_object('type', p_type, 'rows', p_rows, 'last_hour', v_recent), v_org);
    perform private.notify_staff(p_event_id, array['platform_admin']::public.app_role[], 'export.alert',
      jsonb_build_object('type', p_type, 'rows', p_rows, 'event_id', p_event_id));
  end if;
end $$;
revoke all on function public.log_export(uuid, text, integer) from public, anon;
grant execute on function public.log_export(uuid, text, integer) to authenticated;
