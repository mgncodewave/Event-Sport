-- P07 (3/3): the export of an event's payments is audited before it is served.
--
-- Doc 09 §8.4: an export of money is a way data leaves, so it leaves a trace (who, which event, how many rows) in the
-- `exports` category of the audit log. The file itself is built by the server from what Finance may already read; this
-- only records that it was made. Finance of the event only (the manager reads no payment, so exports none).

create function public.log_payments_export(p_event_id uuid, p_rows integer)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not private.is_finance_of_event(p_event_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_rows is null or p_rows < 0 then
    raise exception 'invalid_rows' using errcode = '22023';
  end if;
  select e.organization_id into v_org from public.events e where e.id = p_event_id;
  perform private.write_audit('exports', 'payments.exported', 'event', p_event_id::text, null,
    jsonb_build_object('rows', p_rows), v_org);
end $$;
revoke all on function public.log_payments_export(uuid, integer) from public, anon;
grant execute on function public.log_payments_export(uuid, integer) to authenticated;
