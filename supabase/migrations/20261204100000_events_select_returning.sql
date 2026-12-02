-- P03 fix: a manager could not create an event with `insert ... returning` (the way the application does it).
--
-- INSERT ... RETURNING also checks the SELECT policies against the new row. The staff policy called
-- private.can_read_event(id), which re-reads public.events to find the organization of the event. That inner query is
-- STABLE and runs on the snapshot of the calling statement: it cannot see the row that statement is inserting, so the
-- organization came back null, nobody was "staff of the event", and the whole insert was refused with 42501.
--
-- The policy now hands the organization of the row itself to the 3-argument predicate: no second read of the table,
-- the same rule (platform admin, or any staff role of the event or of its whole organization).
-- The child tables keep can_read_event(event_id): their parent row exists by the time they are read or written.
drop policy events_select_staff on public.events;
create policy events_select_staff on public.events for select to authenticated
  using ((
    select private.is_platform_admin()
        or private.is_event_staff(id, organization_id,
             array['event_manager', 'finance', 'document_verifier', 'communication', 'door_agent']::public.app_role[])
  ));
