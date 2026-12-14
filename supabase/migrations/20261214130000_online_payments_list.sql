-- Online (Mobile Money) payments of one event for its manager: the list the finance screen showed only to Finance.
-- Row security gives a manager no payment, so this reads through a definer function: one line per payment, the payer
-- already masked, no registration or participant identity. Finance and platform administrators may read it too.
create function public.event_online_payments(p_event_id uuid)
returns table (
  id uuid,
  created_at timestamptz,
  unique_reference text,
  operator text,
  amount_fcfa integer,
  status public.payment_status,
  payer_masked text,
  receipt_number integer
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_event_staff(p_event_id, array['event_manager', 'finance', 'platform_admin']::public.app_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select p.id, p.created_at, p.unique_reference, p.operator, p.amount_fcfa, p.status, p.payer_masked, r.number
      from public.payments p
      left join public.receipts r on r.payment_id = p.id
     where p.event_id = p_event_id and p.mode = 'mobile_money'
     order by p.created_at desc
     limit 300;
end $$;
revoke all on function public.event_online_payments(uuid) from public, anon;
grant execute on function public.event_online_payments(uuid) to authenticated;
