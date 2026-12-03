-- =====================================================================
-- Event Sport · X1 review of release R1: a deleted file must not leave its objects in the bucket (SEC-31, T36).
--
-- Found: `documents.registration_id` cascades, and `private.categories_registration_guard` deletes the files (draft,
-- abandoned, expired) of a category that a manager removes. The rows of their deposits went with them, and so did
-- the only list the deletion job reads: the identity papers of minors stayed in the private bucket for good, with
-- no report. The database cannot delete an object itself (the store owns the bytes), so it now keeps a trace of
-- every path that loses its row; the job removes the object and then the trace, exactly as for a document.
-- =====================================================================

create table public.document_storage_tombstones (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null unique,
  created_at timestamptz not null default now()
);
alter table public.document_storage_tombstones enable row level security;
revoke all on public.document_storage_tombstones from anon, authenticated;

-- A path loses its row: the object is now owed a deletion. Skipped when the deletion job itself removes the row
-- (it has just taken the object away), so that the job does not create work for the next run.
create function private.documents_leave_trace() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.storage_path is not null and coalesce(current_setting('app.documents_purge', true), 'off') <> 'on' then
    insert into public.document_storage_tombstones (storage_path) values (old.storage_path)
    on conflict (storage_path) do nothing;
  end if;
  return old;
end $$;
revoke all on function private.documents_leave_trace() from public;
create trigger documents_leave_trace before delete on public.documents
  for each row execute function private.documents_leave_trace();

-- Same answer as before for the rows of `documents`, plus the objects whose row is gone (due at once).
-- Same signature and same grants (service key only): CREATE OR REPLACE keeps both.
create or replace function public.documents_due_for_deletion(p_limit integer default 200)
returns table (id uuid, storage_path text, delete_after timestamptz)
language sql security definer set search_path = '' as $$
  select u.id, u.storage_path, u.delete_after
  from (
    select d.id, d.storage_path, d.delete_after
    from public.documents d
    where d.deleted_at is null
      and (d.delete_after <= now() or (d.status = 'uploading' and d.created_at < now() - interval '2 hours'))
    union all
    select t.id, t.storage_path, t.created_at
    from public.document_storage_tombstones t
  ) u
  order by u.delete_after
  limit greatest(p_limit, 1)
$$;

-- Once the objects are removed from the bucket: also drops the traces. The count stays the number of documents
-- marked deleted (a trace is not a document).
create or replace function public.mark_documents_deleted(p_ids uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  perform set_config('app.documents_purge', 'on', true);
  delete from public.documents where id = any (p_ids) and status = 'uploading';
  delete from public.document_storage_tombstones where id = any (p_ids);
  perform set_config('app.documents_purge', 'off', true);
  update public.documents set deleted_at = now(), storage_path = null
   where id = any (p_ids) and deleted_at is null and status <> 'uploading';
  get diagnostics v_count = row_count;
  return v_count;
end $$;
