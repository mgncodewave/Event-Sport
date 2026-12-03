-- P06 (task 4): the consents of a registration are tied to the version of the texts the person was shown.
-- The texts are provisional (to be read by a lawyer before any real use): when they change, the version changes, and
-- an acceptance already recorded still says which text it was given for. The server stamps it; nothing sends it.

alter table public.registrations add column consent_texts_version text;

create function private.consent_texts_version() returns text
language sql immutable set search_path = '' as $$ select '2026-12-provisoire-1' $$;

-- Same function as in 20261205120000_registrations.sql, plus the version stamped whenever a consent is given
-- (and cleared when none is left). The signature does not change, so the grants stay.
create or replace function public.save_registration_draft(
  p_registration_id uuid,
  p_category_id uuid,
  p_accept_rules boolean,
  p_consent_participation boolean,
  p_consent_image boolean,
  p_consent_health boolean,
  p_health_info text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.registrations;
  p public.participants;
  c public.categories;
  v_age integer;
  v_rules uuid;
  v_health text := nullif(btrim(coalesce(p_health_info, '')), '');
  v_participation boolean;
  v_health_given boolean;
begin
  select * into r from public.registrations where id = p_registration_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  p := private.assert_can_register(r.participant_id);
  -- An expired file holds no seat: the acceptances can be given again before taking a new hold (e.g. new rules).
  if r.status not in ('draft', 'expired') then
    raise exception 'not_a_draft' using errcode = 'P0001';
  end if;
  if v_health is not null and char_length(v_health) > 500 then
    raise exception 'health_info_too_long' using errcode = '22001';
  end if;
  select cc.age into v_age from public.compute_category(r.event_id, p.birth_date, p.sex) cc where cc.category_id = p_category_id;
  if not found then
    raise exception 'category_not_eligible' using errcode = 'P0001';
  end if;
  select * into c from public.categories where id = p_category_id and event_id = r.event_id;
  select er.id into v_rules from public.event_rules er where er.event_id = r.event_id and er.is_active;
  v_participation := p_consent_participation and private.is_minor(p.birth_date);
  v_health_given := p_consent_health and v_health is not null;
  update public.registrations set
    category_id = c.id,
    amount_fcfa = c.price_fcfa,
    age_at_reference = v_age,
    rules_id = case when p_accept_rules then v_rules else null end,
    rules_accepted_at = case when p_accept_rules and v_rules is not null
                             then case when r.rules_id = v_rules then coalesce(r.rules_accepted_at, now()) else now() end end,
    consent_participation_at = case when v_participation then coalesce(r.consent_participation_at, now()) end,
    consent_image_at = case when p_consent_image then coalesce(r.consent_image_at, now()) end,
    consent_health_at = case when v_health_given then coalesce(r.consent_health_at, now()) end,
    consent_texts_version = case when v_participation or p_consent_image or v_health_given
                                 then private.consent_texts_version() end
  where id = r.id;
  if v_health_given then
    insert into public.registration_health (registration_id, info, consent_at)
    values (r.id, v_health, now())
    on conflict (registration_id) do update set info = excluded.info, updated_at = now();
  else
    delete from public.registration_health where registration_id = r.id;
  end if;
end $$;
