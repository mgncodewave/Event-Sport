-- P11 (part 3): technical health board for platform admins (task 6). Counts only: nothing personal leaves.
--   Last backup is a provider fact (Supabase dashboard), not readable from SQL: the page says so.
create function public.platform_health()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'webhooks_24h', (select count(*) from public.webhook_events where received_at > now() - interval '24 hours'),
    'webhooks_unmatched_24h', (select count(*) from public.webhook_events where received_at > now() - interval '24 hours' and payment_id is null),
    'payments_pending_30min', (select count(*) from public.payments where status = 'pending' and created_at < now() - interval '30 minutes'),
    'payments_mismatch', (select count(*) from public.payments where status = 'mismatch'),
    'notifications_queued', (select count(*) from public.notification_outbox where status = 'queued'),
    'notifications_due', (select count(*) from public.notification_outbox where status = 'queued' and next_attempt_at <= now()),
    'notifications_failed_24h', (select count(*) from public.notification_outbox where status = 'failed' and closed_at > now() - interval '24 hours'),
    'checkin_incidents_open', (select count(*) from public.checkin_incidents where resolved_at is null),
    'incidents_open', (select count(*) from public.event_incidents where status = 'open'),
    'critical_risks_open', (select count(*) from public.event_risks where score >= 15 and status in ('open', 'mitigating')),
    'last_audit_at', (select max(at) from public.audit_log)
  );
end $$;
revoke all on function public.platform_health() from public, anon;
grant execute on function public.platform_health() to authenticated;

-- Audit log viewer (S24): read only, platform admins (aal2), filters by category, action, actor and period. The table itself
-- refuses every update, delete and truncate (T16); this function only reads.
create function public.audit_search(
  p_category public.audit_category default null, p_action text default null, p_actor uuid default null,
  p_from timestamptz default null, p_to timestamptz default null, p_limit integer default 50, p_offset integer default 0
) returns table (
  id bigint, at timestamptz, category public.audit_category, action text, actor_id uuid, actor_role text,
  target_type text, target_id text, meta jsonb, total bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select a.id, a.at, a.category, a.action, a.actor_id, a.actor_role, a.target_type, a.target_id, a.meta, count(*) over ()
      from public.audit_log a
     where (p_category is null or a.category = p_category)
       and (p_action is null or a.action ilike '%' || replace(replace(trim(p_action), '%', ''), '_', '\_') || '%')
       and (p_actor is null or a.actor_id = p_actor)
       and (p_from is null or a.at >= p_from)
       and (p_to is null or a.at < p_to)
     order by a.at desc, a.id desc
     limit greatest(1, least(coalesce(p_limit, 50), 200)) offset greatest(coalesce(p_offset, 0), 0);
end $$;
revoke all on function public.audit_search(public.audit_category, text, uuid, timestamptz, timestamptz, integer, integer) from public, anon;
grant execute on function public.audit_search(public.audit_category, text, uuid, timestamptz, timestamptz, integer, integer) to authenticated;
