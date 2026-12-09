-- S16: participants list for the manager of an event (numbers masked). Read through a function, not through wider row
-- security on registrations and participants: the function returns names, category, status and a masked phone, nothing else.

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

-- Dashboard figures: one row per file (status and opening time, nothing that identifies a person) for the staff of the event.
-- The dashboard used to read `registrations` through row security, which a manager does not have: it always counted zero.
create function public.event_registration_rows(p_event_id uuid)
returns table (status public.registration_status, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can_read_event(p_event_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select r.status, r.created_at from public.registrations r
     where r.event_id = p_event_id and r.status <> 'draft'
     order by r.created_at limit 5000;
end $$;
revoke all on function public.event_registration_rows(uuid) from public, anon;
grant execute on function public.event_registration_rows(uuid) to authenticated;
