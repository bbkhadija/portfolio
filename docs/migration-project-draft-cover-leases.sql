-- Temporary, administrator-owned reservations for private project draft covers.
-- This migration does not upload, move, or delete Storage objects.
-- Apply migration-project-draft-created-by.sql first.

begin;

create table if not exists public.project_draft_asset_leases (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null unique,
  -- These identifiers intentionally have no cascading foreign keys: lease
  -- metadata must survive draft or account deletion until it expires.
  draft_id uuid not null,
  admin_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  updated_at timestamptz not null default clock_timestamp(),
  constraint project_draft_asset_leases_path_length_check
    check (char_length(storage_path) between 1 and 1024),
  constraint project_draft_asset_leases_expiry_check
    check (expires_at > created_at)
);

create index if not exists project_draft_asset_leases_expires_at_idx
  on public.project_draft_asset_leases (expires_at);

alter table public.project_draft_asset_leases enable row level security;

revoke all on table public.project_draft_asset_leases from public, anon, authenticated;
grant select on table public.project_draft_asset_leases to authenticated;

drop policy if exists "admins read own project draft asset leases"
  on public.project_draft_asset_leases;
create policy "admins read own project draft asset leases"
  on public.project_draft_asset_leases
  for select
  to authenticated
  using (public.is_admin() and admin_id = auth.uid());

create or replace function public.project_draft_asset_path_is_valid(
  p_storage_path text,
  p_draft_id uuid,
  p_admin_id uuid
)
returns boolean
language sql
immutable
set search_path = pg_catalog, public
as $$
  select
    p_storage_path is not null
    and p_draft_id is not null
    and p_admin_id is not null
    and p_storage_path = btrim(p_storage_path)
    and char_length(p_storage_path) between 1 and 1024
    and split_part(p_storage_path, '/', 1) = p_admin_id::text
    and split_part(p_storage_path, '/', 2) = p_draft_id::text
    and array_length(string_to_array(p_storage_path, '/'), 1) = 3
    and split_part(p_storage_path, '/', 3) not in ('', '.', '..')
    and position(chr(92) in p_storage_path) = 0
$$;

create or replace function public.reserve_project_draft_asset_lease(
  p_draft_id uuid,
  p_storage_path text
)
returns timestamptz
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_expires_at timestamptz;
begin
  if v_admin_id is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  if not public.project_draft_asset_path_is_valid(p_storage_path, p_draft_id, v_admin_id) then
    raise exception 'Storage path does not match the administrator and draft'
      using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.project_drafts d
    where d.id = p_draft_id
      and d.created_by = v_admin_id
  ) then
    raise exception 'Project draft not found or not owned by administrator'
      using errcode = '42501';
  end if;

  insert into public.project_draft_asset_leases (
    storage_path,
    draft_id,
    admin_id,
    expires_at,
    updated_at
  )
  values (
    p_storage_path,
    p_draft_id,
    v_admin_id,
    clock_timestamp() + interval '24 hours',
    clock_timestamp()
  )
  -- Expired paths stay reserved as tombstones; uploads always use fresh paths.
  on conflict (storage_path) do update
  set expires_at = clock_timestamp() + interval '24 hours',
      updated_at = clock_timestamp()
  where project_draft_asset_leases.draft_id = excluded.draft_id
    and project_draft_asset_leases.admin_id = excluded.admin_id
    and project_draft_asset_leases.expires_at > clock_timestamp()
  returning expires_at into v_expires_at;

  if v_expires_at is null then
    raise exception 'Storage path is already reserved or its reservation expired'
      using errcode = '23505';
  end if;

  return v_expires_at;
end;
$$;

create or replace function public.renew_project_draft_asset_lease(
  p_draft_id uuid,
  p_storage_path text
)
returns timestamptz
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_expires_at timestamptz;
begin
  if v_admin_id is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  if not public.project_draft_asset_path_is_valid(p_storage_path, p_draft_id, v_admin_id) then
    raise exception 'Storage path does not match the administrator and draft'
      using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.project_drafts d
    where d.id = p_draft_id
      and d.created_by = v_admin_id
  ) then
    raise exception 'Project draft not found or not owned by administrator'
      using errcode = '42501';
  end if;

  update public.project_draft_asset_leases
  set expires_at = clock_timestamp() + interval '24 hours',
      updated_at = clock_timestamp()
  where storage_path = p_storage_path
    and draft_id = p_draft_id
    and admin_id = v_admin_id
    and expires_at > clock_timestamp()
  returning expires_at into v_expires_at;

  if v_expires_at is null then
    raise exception 'No active reservation exists for this path'
      using errcode = 'P0002';
  end if;

  return v_expires_at;
end;
$$;

create or replace function public.release_project_draft_asset_lease(
  p_draft_id uuid,
  p_storage_path text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_admin_id uuid := auth.uid();
begin
  if v_admin_id is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  if not public.project_draft_asset_path_is_valid(p_storage_path, p_draft_id, v_admin_id) then
    raise exception 'Storage path does not match the administrator and draft'
      using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.project_drafts d
    where d.id = p_draft_id
      and d.created_by = v_admin_id
  ) then
    raise exception 'Project draft not found or not owned by administrator'
      using errcode = '42501';
  end if;

  delete from public.project_draft_asset_leases
  where storage_path = p_storage_path
    and draft_id = p_draft_id
    and admin_id = v_admin_id;

  return true;
end;
$$;

create or replace function public.verify_project_draft_asset_lease(
  p_draft_id uuid,
  p_storage_path text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_admin_id uuid := auth.uid();
begin
  if v_admin_id is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  if not public.project_draft_asset_path_is_valid(p_storage_path, p_draft_id, v_admin_id) then
    return false;
  end if;

  if not exists (
    select 1
    from public.project_drafts d
    where d.id = p_draft_id
      and d.created_by = v_admin_id
  ) then
    raise exception 'Project draft not found or not owned by administrator'
      using errcode = '42501';
  end if;

  return exists (
    select 1
    from public.project_draft_asset_leases l
    where l.storage_path = p_storage_path
      and l.draft_id = p_draft_id
      and l.admin_id = v_admin_id
      and l.expires_at > clock_timestamp()
  );
end;
$$;

revoke all on function public.project_draft_asset_path_is_valid(text, uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.reserve_project_draft_asset_lease(uuid, text)
  from public, anon, authenticated;
revoke all on function public.renew_project_draft_asset_lease(uuid, text)
  from public, anon, authenticated;
revoke all on function public.release_project_draft_asset_lease(uuid, text)
  from public, anon, authenticated;
revoke all on function public.verify_project_draft_asset_lease(uuid, text)
  from public, anon, authenticated;

grant execute on function public.reserve_project_draft_asset_lease(uuid, text)
  to authenticated;
grant execute on function public.renew_project_draft_asset_lease(uuid, text)
  to authenticated;
grant execute on function public.release_project_draft_asset_lease(uuid, text)
  to authenticated;
grant execute on function public.verify_project_draft_asset_lease(uuid, text)
  to authenticated;

commit;
