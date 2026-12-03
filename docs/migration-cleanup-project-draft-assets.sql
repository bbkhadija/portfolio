-- Coordination and audit support for the cleanup-project-draft-assets Edge Function.
-- Apply migration-project-draft-created-by.sql and migration-project-draft-cover-leases.sql first.
-- This migration does not inspect or modify Storage objects.
-- Disable live cleanup and stop old Edge invocations before applying; old code
-- does not use the claim-state RPCs. Re-enable only after the new code is installed.

begin;

do $$
declare
  v_table text;
  v_column text;
  v_expected_type text;
  v_actual_type text;
begin
  if to_regclass('public.project_draft_asset_leases') is null
    or to_regclass('public.project_drafts') is null
    or to_regclass('public.project_draft_images') is null then
    raise exception 'Project draft and asset lease migrations must be applied first';
  end if;

  for v_table, v_column, v_expected_type in
    select * from (values
      ('project_drafts', 'id', 'uuid'),
      ('project_drafts', 'created_by', 'uuid'),
      ('project_drafts', 'cover_private_path', 'text'),
      ('project_drafts', 'cover_source', null),
      ('project_draft_images', 'id', null),
      ('project_draft_images', 'private_path', 'text'),
      ('project_draft_images', 'source_kind', null),
      ('project_draft_images', 'draft_id', 'uuid'),
      ('project_draft_asset_leases', 'storage_path', 'text'),
      ('project_draft_asset_leases', 'draft_id', 'uuid'),
      ('project_draft_asset_leases', 'admin_id', 'uuid'),
      ('project_draft_asset_leases', 'expires_at', 'timestamp with time zone')
    ) as expected(table_name, column_name, expected_type)
  loop
    select format_type(a.atttypid, a.atttypmod)
      into v_actual_type
    from pg_catalog.pg_attribute a
    where a.attrelid = format('public.%I', v_table)::regclass
      and a.attname = v_column
      and a.attnum > 0
      and not a.attisdropped;

    if not found then
      raise exception 'Required column public.%.% is missing', v_table, v_column;
    end if;
    if v_expected_type is not null and v_actual_type <> v_expected_type then
      raise exception
        'Incompatible type for public.%.%: expected %, found %',
        v_table, v_column, v_expected_type, v_actual_type;
    end if;
  end loop;

  if to_regclass('public.user_roles') is null
    or not exists (
      select 1 from pg_catalog.pg_attribute a
      where a.attrelid = 'public.user_roles'::regclass
        and a.attname = 'user_id'
        and a.atttypid = 'uuid'::regtype
        and a.attnum > 0
        and not a.attisdropped
    )
    or not exists (
      select 1 from pg_catalog.pg_attribute a
      where a.attrelid = 'public.user_roles'::regclass
        and a.attname = 'role'
        and a.attnum > 0
        and not a.attisdropped
    )
    or to_regprocedure('public.is_admin()') is null
    or to_regprocedure('public.project_draft_asset_path_is_valid(text,uuid,uuid)') is null
    or to_regprocedure('public.reserve_project_draft_asset_lease(uuid,text)') is null
    or to_regprocedure('public.renew_project_draft_asset_lease(uuid,text)') is null
    or to_regprocedure('public.release_project_draft_asset_lease(uuid,text)') is null then
    raise exception 'Required project draft authorization or lease RPC dependency is missing';
  end if;
  if not exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = 'public.project_drafts'::regclass
      and a.attname = 'created_by'
      and a.attnotnull
      and a.attnum > 0
      and not a.attisdropped
  ) then
    raise exception 'project_drafts.created_by must be NOT NULL';
  end if;
  if not exists (
    select 1
    from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    join pg_catalog.pg_proc p on p.oid = t.tgfoid
    join pg_catalog.pg_namespace pn on pn.oid = p.pronamespace
    where n.nspname = 'public'
      and c.relname = 'project_drafts'
      and t.tgname = 'project_drafts_track_changes'
      and t.tgenabled in ('O', 'A')
      and not t.tgisinternal
      and t.tgtype::integer = 23
      and pn.nspname = 'public'
      and p.proname = 'track_project_draft_changes'
  ) then
    raise exception 'The creator ownership trigger from migration-project-draft-created-by.sql is missing or incompatible';
  end if;
  if not exists (
    select 1
    from pg_catalog.pg_policy p
    where p.polrelid = 'public.project_draft_asset_leases'::regclass
      and p.polname = 'admins read own project draft asset leases'
      and p.polcmd = 'r'
  ) then
    raise exception 'The owner-scoped lease read policy from migration-project-draft-cover-leases.sql is missing';
  end if;
  if pg_get_function_result('public.is_admin()'::regprocedure) <> 'boolean'
    or pg_get_function_result('public.project_draft_asset_path_is_valid(text,uuid,uuid)'::regprocedure) <> 'boolean'
    or pg_get_function_result('public.reserve_project_draft_asset_lease(uuid,text)'::regprocedure) <> 'timestamp with time zone'
    or pg_get_function_result('public.renew_project_draft_asset_lease(uuid,text)'::regprocedure) <> 'timestamp with time zone'
    or pg_get_function_result('public.release_project_draft_asset_lease(uuid,text)'::regprocedure) <> 'boolean' then
    raise exception 'Project draft authorization or lease RPC return signatures are incompatible';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_constraint c
    where c.conrelid = 'public.project_draft_asset_leases'::regclass
      and c.contype = 'u'
      and array_length(c.conkey, 1) = 1
      and c.conkey[1] = (
        select a.attnum
        from pg_catalog.pg_attribute a
        where a.attrelid = c.conrelid
          and a.attname = 'storage_path'
          and a.attnum > 0
          and not a.attisdropped
      )
  ) then
    raise exception 'project_draft_asset_leases.storage_path must have a unique constraint';
  end if;
  if not exists (
    select 1
    from pg_catalog.pg_indexes i
    where i.schemaname = 'public'
      and i.tablename = 'project_draft_asset_leases'
      and i.indexname = 'project_draft_asset_leases_expires_at_idx'
      and i.indexdef like '%(expires_at)%'
  ) then
    raise exception 'The lease-expiry index from migration-project-draft-cover-leases.sql is missing';
  end if;
  if exists (
    select 1
    from pg_catalog.pg_constraint c
    where c.conrelid = 'public.project_draft_asset_leases'::regclass
      and c.contype = 'f'
  ) then
    raise exception 'project_draft_asset_leases must not have foreign keys that can cascade or reject cleanup metadata';
  end if;
  if not exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = 'public.project_draft_asset_leases'::regclass
      and c.relrowsecurity
  ) then
    raise exception 'RLS must be enabled on project_draft_asset_leases';
  end if;
end;
$$;

create table if not exists public.project_draft_asset_cleanup_claims (
  storage_path text primary key,
  claim_token uuid not null unique default gen_random_uuid(),
  claimed_by uuid not null,
  claimed_at timestamptz not null default clock_timestamp(),
  claim_state text not null default 'claimed',
  delete_started_at timestamptz,
  recovery_token uuid,
  recovery_lease_expires_at timestamptz,
  recovery_attempts integer not null default 0,
  last_recovery_at timestamptz,
  constraint project_draft_asset_cleanup_claims_state_check
    check (claim_state in ('claimed', 'deleting', 'deleted')),
  constraint project_draft_asset_cleanup_claims_recovery_attempts_check
    check (recovery_attempts >= 0)
);

alter table public.project_draft_asset_cleanup_claims
  add column if not exists claim_state text not null default 'deleting',
  add column if not exists delete_started_at timestamptz,
  add column if not exists recovery_token uuid,
  add column if not exists recovery_lease_expires_at timestamptz,
  add column if not exists recovery_attempts integer not null default 0,
  add column if not exists last_recovery_at timestamptz;

alter table public.project_draft_asset_cleanup_claims
  alter column claim_state set default 'claimed';

update public.project_draft_asset_cleanup_claims
set delete_started_at = claimed_at
where claim_state = 'deleting'
  and delete_started_at is null;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.project_draft_asset_cleanup_claims'::regclass
      and conname = 'project_draft_asset_cleanup_claims_state_check'
  ) then
    alter table public.project_draft_asset_cleanup_claims
      add constraint project_draft_asset_cleanup_claims_state_check
      check (claim_state in ('claimed', 'deleting', 'deleted'));
  end if;
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.project_draft_asset_cleanup_claims'::regclass
      and conname = 'project_draft_asset_cleanup_claims_recovery_attempts_check'
  ) then
    alter table public.project_draft_asset_cleanup_claims
      add constraint project_draft_asset_cleanup_claims_recovery_attempts_check
      check (recovery_attempts >= 0);
  end if;
end;
$$;

-- Claims in `deleted` are durable tombstones. A claim can only be released
-- before deletion starts, while the path lock proves no delete has begun.
alter table public.project_draft_asset_cleanup_claims enable row level security;
revoke all on table public.project_draft_asset_cleanup_claims from public, anon, authenticated;

create table if not exists public.project_draft_asset_cleanup_audit (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null,
  storage_path text not null,
  detected_at timestamptz not null,
  reason text not null,
  mode text not null check (mode in ('dry_run', 'live')),
  result text not null,
  admin_id uuid not null,
  created_at timestamptz not null default clock_timestamp()
);

create index if not exists project_draft_asset_cleanup_audit_path_created_idx
  on public.project_draft_asset_cleanup_audit (storage_path, created_at desc);

create index if not exists project_draft_asset_cleanup_claims_owner_state_path_idx
  on public.project_draft_asset_cleanup_claims (claimed_by, claim_state, storage_path);

alter table public.project_draft_asset_cleanup_audit enable row level security;
revoke all on table public.project_draft_asset_cleanup_audit from public, anon, authenticated;
grant insert on table public.project_draft_asset_cleanup_audit to service_role;

create or replace function public.block_project_draft_asset_reference_during_cleanup()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_path text;
begin
  v_path := new.cover_private_path;
  if v_path is null then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_path, 0));
  if exists (
    select 1
    from public.project_draft_asset_cleanup_claims c
    where c.storage_path = v_path
  ) then
    raise exception 'Project draft asset is being cleaned up'
      using errcode = '55P03';
  end if;

  return new;
end;
$$;

create or replace function public.block_project_draft_image_reference_during_cleanup()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_path text;
begin
  v_path := new.private_path;
  if v_path is null then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_path, 0));
  if exists (
    select 1
    from public.project_draft_asset_cleanup_claims c
    where c.storage_path = v_path
  ) then
    raise exception 'Project draft asset is being cleaned up'
      using errcode = '55P03';
  end if;

  return new;
end;
$$;

create or replace function public.block_project_draft_lease_during_cleanup()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.storage_path, 0));
  if exists (
    select 1
    from public.project_draft_asset_cleanup_claims c
    where c.storage_path = new.storage_path
  ) then
    raise exception 'Project draft asset is being cleaned up'
      using errcode = '55P03';
  end if;

  return new;
end;
$$;

revoke all on function public.block_project_draft_asset_reference_during_cleanup()
  from public, anon, authenticated;
revoke all on function public.block_project_draft_image_reference_during_cleanup()
  from public, anon, authenticated;
revoke all on function public.block_project_draft_lease_during_cleanup()
  from public, anon, authenticated;

drop trigger if exists project_drafts_block_asset_cleanup_claim
  on public.project_drafts;
create trigger project_drafts_block_asset_cleanup_claim
  before insert or update of cover_source, cover_private_path on public.project_drafts
  for each row
  execute function public.block_project_draft_asset_reference_during_cleanup();

drop trigger if exists project_draft_images_block_asset_cleanup_claim
  on public.project_draft_images;
create trigger project_draft_images_block_asset_cleanup_claim
  before insert or update of source_kind, private_path on public.project_draft_images
  for each row
  execute function public.block_project_draft_image_reference_during_cleanup();

drop trigger if exists project_draft_asset_leases_block_cleanup_claim
  on public.project_draft_asset_leases;
create trigger project_draft_asset_leases_block_cleanup_claim
  before insert or update of storage_path on public.project_draft_asset_leases
  for each row
  execute function public.block_project_draft_lease_during_cleanup();

-- Keep frontend lease RPC signatures stable while serializing each mutation
-- with cleanup claims on the same storage-path lock.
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

  perform pg_advisory_xact_lock(hashtextextended(p_storage_path, 0));
  if exists (
    select 1
    from public.project_draft_asset_cleanup_claims c
    where c.storage_path = p_storage_path
  ) then
    raise exception 'Project draft asset is being cleaned up'
      using errcode = '55P03';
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

-- A renewal and a cleanup claim must serialize on the same path lock.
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

  perform pg_advisory_xact_lock(hashtextextended(p_storage_path, 0));
  if exists (
    select 1
    from public.project_draft_asset_cleanup_claims c
    where c.storage_path = p_storage_path
  ) then
    raise exception 'Project draft asset is being cleaned up'
      using errcode = '55P03';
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

  perform pg_advisory_xact_lock(hashtextextended(p_storage_path, 0));
  if exists (
    select 1
    from public.project_draft_asset_cleanup_claims c
    where c.storage_path = p_storage_path
  ) then
    raise exception 'Project draft asset is being cleaned up'
      using errcode = '55P03';
  end if;

  delete from public.project_draft_asset_leases
  where storage_path = p_storage_path
    and draft_id = p_draft_id
    and admin_id = v_admin_id;

  return true;
end;
$$;

create or replace function public.project_draft_asset_cleanup_ready()
returns boolean
language sql
security definer
set search_path = pg_catalog, public
as $$
  select
    to_regclass('public.project_draft_asset_cleanup_claims') is not null
    and to_regclass('public.project_draft_asset_cleanup_audit') is not null
    and exists (
      select 1 from pg_catalog.pg_class
      where oid = 'public.project_draft_asset_cleanup_claims'::regclass
        and relrowsecurity
    )
    and exists (
      select 1 from pg_catalog.pg_class
      where oid = 'public.project_draft_asset_cleanup_audit'::regclass
        and relrowsecurity
    )
    and exists (
      select 1 from pg_catalog.pg_trigger
      where tgname = 'project_drafts_block_asset_cleanup_claim'
        and tgrelid = 'public.project_drafts'::regclass
        and tgenabled in ('O', 'A')
        and not tgisinternal
    )
    and exists (
      select 1 from pg_catalog.pg_trigger
      where tgname = 'project_draft_images_block_asset_cleanup_claim'
        and tgrelid = 'public.project_draft_images'::regclass
        and tgenabled in ('O', 'A')
        and not tgisinternal
    )
    and exists (
      select 1 from pg_catalog.pg_trigger
      where tgname = 'project_draft_asset_leases_block_cleanup_claim'
        and tgrelid = 'public.project_draft_asset_leases'::regclass
        and tgenabled in ('O', 'A')
        and not tgisinternal
    )
    and exists (
      select 1 from pg_catalog.pg_proc
      where oid = 'public.reserve_project_draft_asset_lease(uuid,text)'::regprocedure
        and prosrc like '%pg_advisory_xact_lock%'
    )
    and exists (
      select 1 from pg_catalog.pg_proc
      where oid = 'public.renew_project_draft_asset_lease(uuid,text)'::regprocedure
        and prosrc like '%pg_advisory_xact_lock%'
    )
    and exists (
      select 1 from pg_catalog.pg_proc
      where oid = 'public.release_project_draft_asset_lease(uuid,text)'::regprocedure
        and prosrc like '%pg_advisory_xact_lock%'
    )
    and to_regprocedure('public.begin_project_draft_asset_cleanup_delete(text,uuid,uuid)') is not null
    and to_regprocedure('public.complete_project_draft_asset_cleanup_delete(text,uuid,uuid)') is not null
    and to_regprocedure('public.list_project_draft_asset_cleanup_claims(uuid,text,integer)') is not null
    and to_regprocedure('public.recover_project_draft_asset_cleanup_claim(text,uuid,uuid,boolean,timestamptz)') is not null
    and to_regprocedure('public.complete_project_draft_asset_cleanup_recovery(text,uuid,uuid,uuid)') is not null
    and has_function_privilege('service_role', 'public.claim_project_draft_asset_cleanup(text,uuid)'::regprocedure, 'EXECUTE')
    and has_function_privilege('service_role', 'public.recover_project_draft_asset_cleanup_claim(text,uuid,uuid,boolean,timestamptz)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('anon', 'public.claim_project_draft_asset_cleanup(text,uuid)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.claim_project_draft_asset_cleanup(text,uuid)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('anon', 'public.validate_project_draft_asset_cleanup_claim(text,uuid,uuid)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.validate_project_draft_asset_cleanup_claim(text,uuid,uuid)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('anon', 'public.begin_project_draft_asset_cleanup_delete(text,uuid,uuid)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.begin_project_draft_asset_cleanup_delete(text,uuid,uuid)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('anon', 'public.complete_project_draft_asset_cleanup_delete(text,uuid,uuid)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.complete_project_draft_asset_cleanup_delete(text,uuid,uuid)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('anon', 'public.list_project_draft_asset_cleanup_claims(uuid,text,integer)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.list_project_draft_asset_cleanup_claims(uuid,text,integer)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('anon', 'public.recover_project_draft_asset_cleanup_claim(text,uuid,uuid,boolean,timestamptz)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.recover_project_draft_asset_cleanup_claim(text,uuid,uuid,boolean,timestamptz)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('anon', 'public.complete_project_draft_asset_cleanup_recovery(text,uuid,uuid,uuid)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.complete_project_draft_asset_cleanup_recovery(text,uuid,uuid,uuid)'::regprocedure, 'EXECUTE')
    and has_function_privilege('service_role', 'public.validate_project_draft_asset_cleanup_claim(text,uuid,uuid)'::regprocedure, 'EXECUTE')
    and has_function_privilege('service_role', 'public.begin_project_draft_asset_cleanup_delete(text,uuid,uuid)'::regprocedure, 'EXECUTE')
    and has_function_privilege('service_role', 'public.complete_project_draft_asset_cleanup_delete(text,uuid,uuid)'::regprocedure, 'EXECUTE')
    and has_function_privilege('service_role', 'public.list_project_draft_asset_cleanup_claims(uuid,text,integer)'::regprocedure, 'EXECUTE')
    and has_function_privilege('service_role', 'public.complete_project_draft_asset_cleanup_recovery(text,uuid,uuid,uuid)'::regprocedure, 'EXECUTE')
    and has_function_privilege('authenticated', 'public.reserve_project_draft_asset_lease(uuid,text)'::regprocedure, 'EXECUTE')
    and has_function_privilege('authenticated', 'public.renew_project_draft_asset_lease(uuid,text)'::regprocedure, 'EXECUTE')
    and has_function_privilege('authenticated', 'public.release_project_draft_asset_lease(uuid,text)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('anon', 'public.reserve_project_draft_asset_lease(uuid,text)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('anon', 'public.renew_project_draft_asset_lease(uuid,text)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('anon', 'public.release_project_draft_asset_lease(uuid,text)'::regprocedure, 'EXECUTE')
$$;

create or replace function public.claim_project_draft_asset_cleanup(
  p_storage_path text,
  p_admin_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_path_admin_id uuid;
  v_draft_id uuid;
  v_claim_token uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role required' using errcode = '42501';
  end if;

  if p_storage_path is null
    or char_length(p_storage_path) > 1024
    or p_storage_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9]+-[a-z0-9]{6}[.][a-z0-9]{1,10}$' then
    return jsonb_build_object('status', 'invalid_path', 'reason', 'malformed_path');
  end if;

  v_path_admin_id := split_part(p_storage_path, '/', 1)::uuid;
  v_draft_id := split_part(p_storage_path, '/', 2)::uuid;
  if p_admin_id is null or p_admin_id <> v_path_admin_id then
    return jsonb_build_object('status', 'invalid_path', 'reason', 'admin_path_mismatch');
  end if;

  if not exists (
    select 1
    from public.user_roles r
    where r.user_id = p_admin_id
      and r.role = 'admin'
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_storage_path, 0));

  if exists (
    select 1 from public.project_drafts d
    where d.id = v_draft_id
      and d.created_by is distinct from p_admin_id
  ) then
    return jsonb_build_object('status', 'protected', 'reason', 'draft_owner_mismatch');
  end if;
  if exists (
    select 1 from public.project_drafts d
    where d.cover_private_path = p_storage_path
  ) then
    return jsonb_build_object('status', 'protected', 'reason', 'referenced_by_draft_cover');
  end if;
  if exists (
    select 1 from public.project_draft_images i
    where i.private_path = p_storage_path
  ) then
    return jsonb_build_object('status', 'protected', 'reason', 'referenced_by_gallery');
  end if;
  if exists (
    select 1 from public.project_draft_asset_leases l
    where l.storage_path = p_storage_path
      and l.expires_at > clock_timestamp()
  ) then
    return jsonb_build_object('status', 'protected', 'reason', 'active_lease');
  end if;

  insert into public.project_draft_asset_cleanup_claims (
    storage_path,
    claimed_by
  )
  values (p_storage_path, p_admin_id)
  on conflict (storage_path) do nothing
  returning claim_token into v_claim_token;

  if v_claim_token is null then
    return jsonb_build_object('status', 'already_claimed', 'reason', 'cleanup_claim_exists');
  end if;

  return jsonb_build_object('status', 'claimed', 'claim_token', v_claim_token);
end;
$$;

create or replace function public.validate_project_draft_asset_cleanup_claim(
  p_storage_path text,
  p_claim_token uuid,
  p_admin_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role required' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.user_roles r
    where r.user_id = p_admin_id
      and r.role = 'admin'
  ) then
    return jsonb_build_object('status', 'unsafe', 'reason', 'admin_role_missing');
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_storage_path, 0));

  if not exists (
    select 1 from public.project_draft_asset_cleanup_claims c
    where c.storage_path = p_storage_path
      and c.claim_token = p_claim_token
      and c.claimed_by = p_admin_id
      and c.claim_state = 'claimed'
  ) then
    return jsonb_build_object('status', 'unsafe', 'reason', 'claim_not_found');
  end if;

  if exists (
    select 1 from public.project_drafts d
    where d.cover_private_path = p_storage_path
  ) then
    return jsonb_build_object('status', 'unsafe', 'reason', 'referenced_by_draft_cover');
  end if;
  if exists (
    select 1 from public.project_draft_images i
    where i.private_path = p_storage_path
  ) then
    return jsonb_build_object('status', 'unsafe', 'reason', 'referenced_by_gallery');
  end if;
  if exists (
    select 1 from public.project_draft_asset_leases l
    where l.storage_path = p_storage_path
      and l.expires_at > clock_timestamp()
  ) then
    return jsonb_build_object('status', 'unsafe', 'reason', 'active_lease');
  end if;

  return jsonb_build_object('status', 'safe');
end;
$$;

create or replace function public.begin_project_draft_asset_cleanup_delete(
  p_storage_path text,
  p_claim_token uuid,
  p_admin_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_claim_state text;
  v_recovery_until timestamptz;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role required' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.user_roles r
    where r.user_id = p_admin_id
      and r.role = 'admin'
  ) then
    return jsonb_build_object('status', 'unsafe', 'reason', 'admin_role_missing');
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_storage_path, 0));

  select c.claim_state, c.recovery_lease_expires_at
    into v_claim_state, v_recovery_until
  from public.project_draft_asset_cleanup_claims c
  where c.storage_path = p_storage_path
    and c.claim_token = p_claim_token
    and c.claimed_by = p_admin_id
  for update;

  if not found or v_claim_state <> 'claimed' then
    return jsonb_build_object('status', 'unsafe', 'reason', 'claim_not_available');
  end if;
  if v_recovery_until > clock_timestamp() then
    return jsonb_build_object('status', 'unsafe', 'reason', 'recovery_in_progress');
  end if;
  if exists (
    select 1 from public.project_drafts d
    where d.cover_private_path = p_storage_path
  ) then
    return jsonb_build_object('status', 'unsafe', 'reason', 'referenced_by_draft_cover');
  end if;
  if exists (
    select 1 from public.project_draft_images i
    where i.private_path = p_storage_path
  ) then
    return jsonb_build_object('status', 'unsafe', 'reason', 'referenced_by_gallery');
  end if;
  if exists (
    select 1 from public.project_draft_asset_leases l
    where l.storage_path = p_storage_path
      and l.expires_at > clock_timestamp()
  ) then
    return jsonb_build_object('status', 'unsafe', 'reason', 'active_lease');
  end if;

  update public.project_draft_asset_cleanup_claims
  set claim_state = 'deleting',
      delete_started_at = clock_timestamp()
  where storage_path = p_storage_path
    and claim_token = p_claim_token
    and claimed_by = p_admin_id
    and claim_state = 'claimed';

  if not found then
    return jsonb_build_object('status', 'unsafe', 'reason', 'claim_state_changed');
  end if;

  return jsonb_build_object('status', 'safe');
end;
$$;

create or replace function public.complete_project_draft_asset_cleanup_delete(
  p_storage_path text,
  p_claim_token uuid,
  p_admin_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_claim_state text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role required' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.user_roles r
    where r.user_id = p_admin_id
      and r.role = 'admin'
  ) then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_storage_path, 0));

  select c.claim_state into v_claim_state
  from public.project_draft_asset_cleanup_claims c
  where c.storage_path = p_storage_path
    and c.claim_token = p_claim_token
    and c.claimed_by = p_admin_id
  for update;
  if not found then
    return false;
  end if;

  if exists (
    select 1 from public.project_drafts d
    where d.cover_private_path = p_storage_path
  ) or exists (
    select 1 from public.project_draft_images i
    where i.private_path = p_storage_path
  ) or exists (
    select 1 from public.project_draft_asset_leases l
    where l.storage_path = p_storage_path
      and l.expires_at > clock_timestamp()
  ) then
    return false;
  end if;

  if v_claim_state = 'deleted' then
    return true;
  end if;
  if v_claim_state <> 'deleting' then
    return false;
  end if;

  update public.project_draft_asset_cleanup_claims
  set claim_state = 'deleted',
      recovery_lease_expires_at = null
  where storage_path = p_storage_path
    and claim_token = p_claim_token
    and claimed_by = p_admin_id
    and claim_state = 'deleting';
  return found;
end;
$$;

create or replace function public.list_project_draft_asset_cleanup_claims(
  p_admin_id uuid,
  p_after_path text,
  p_limit integer
)
returns table (
  storage_path text,
  claim_token uuid,
  claim_state text,
  claimed_at timestamptz
)
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.user_roles r
    where r.user_id = p_admin_id
      and r.role = 'admin'
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  return query
  select c.storage_path, c.claim_token, c.claim_state, c.claimed_at
  from public.project_draft_asset_cleanup_claims c
  where c.claimed_by = p_admin_id
    and c.claim_state in ('claimed', 'deleting')
    and (p_after_path is null or c.storage_path > p_after_path)
  order by c.storage_path
  limit greatest(1, least(coalesce(p_limit, 100), 100));
end;
$$;

create or replace function public.recover_project_draft_asset_cleanup_claim(
  p_storage_path text,
  p_claim_token uuid,
  p_admin_id uuid,
  p_object_exists boolean,
  p_object_created_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_claim_state text;
  v_claimed_at timestamptz;
  v_delete_started_at timestamptz;
  v_recovery_until timestamptz;
  v_recovery_token uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role required' using errcode = '42501';
  end if;
  if p_storage_path is null
    or p_admin_id is null
    or p_object_exists is null
    or p_storage_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9]+-[a-z0-9]{6}[.][a-z0-9]{1,10}$'
    or split_part(p_storage_path, '/', 1)::uuid <> p_admin_id then
    return jsonb_build_object('status', 'error', 'reason', 'invalid_recovery_input');
  end if;
  if not exists (
    select 1 from public.user_roles r
    where r.user_id = p_admin_id
      and r.role = 'admin'
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_storage_path, 0));

  select c.claim_state, c.claimed_at, c.delete_started_at, c.recovery_lease_expires_at
    into v_claim_state, v_claimed_at, v_delete_started_at, v_recovery_until
  from public.project_draft_asset_cleanup_claims c
  where c.storage_path = p_storage_path
    and c.claim_token = p_claim_token
    and c.claimed_by = p_admin_id
  for update;
  if not found then
    return jsonb_build_object('status', 'error', 'reason', 'claim_not_found');
  end if;

  if exists (
    select 1 from public.project_drafts d
    where d.cover_private_path = p_storage_path
  ) then
    return jsonb_build_object('status', 'protected', 'reason', 'referenced_by_draft_cover');
  end if;
  if exists (
    select 1 from public.project_draft_images i
    where i.private_path = p_storage_path
  ) then
    return jsonb_build_object('status', 'protected', 'reason', 'referenced_by_gallery');
  end if;
  if exists (
    select 1 from public.project_draft_asset_leases l
    where l.storage_path = p_storage_path
      and l.expires_at > clock_timestamp()
  ) then
    return jsonb_build_object('status', 'protected', 'reason', 'active_lease');
  end if;

  if v_claim_state = 'deleted' then
    if p_object_exists then
      return jsonb_build_object('status', 'protected', 'reason', 'deleted_tombstone_object_reappeared');
    end if;
    return jsonb_build_object('status', 'already_finalized');
  end if;

  if v_claim_state = 'claimed' then
    if clock_timestamp() - v_claimed_at < interval '5 minutes' then
      return jsonb_build_object('status', 'in_progress', 'reason', 'claim_grace_period');
    end if;
    if p_object_exists then
      delete from public.project_draft_asset_cleanup_claims c
      where c.storage_path = p_storage_path
        and c.claim_token = p_claim_token
        and c.claimed_by = p_admin_id
        and c.claim_state = 'claimed';
      if found then
        return jsonb_build_object('status', 'released');
      end if;
      return jsonb_build_object('status', 'error', 'reason', 'claim_state_changed');
    end if;

    update public.project_draft_asset_cleanup_claims
    set claim_state = 'deleted',
        recovery_token = null,
        recovery_lease_expires_at = null,
        last_recovery_at = clock_timestamp(),
        recovery_attempts = recovery_attempts + 1
    where storage_path = p_storage_path
      and claim_token = p_claim_token
      and claimed_by = p_admin_id
      and claim_state = 'claimed';
    return jsonb_build_object('status', 'finalized', 'reason', 'object_absent');
  end if;

  if v_claim_state <> 'deleting' then
    return jsonb_build_object('status', 'error', 'reason', 'unknown_claim_state');
  end if;

  if not p_object_exists then
    update public.project_draft_asset_cleanup_claims
    set claim_state = 'deleted',
        recovery_lease_expires_at = null,
        last_recovery_at = clock_timestamp(),
        recovery_attempts = recovery_attempts + 1
    where storage_path = p_storage_path
      and claim_token = p_claim_token
      and claimed_by = p_admin_id
      and claim_state = 'deleting';
    return jsonb_build_object('status', 'finalized', 'reason', 'object_absent');
  end if;

  if p_object_created_at is null
    or p_object_created_at > clock_timestamp() - interval '24 hours' then
    return jsonb_build_object('status', 'protected', 'reason', 'object_age_unverified');
  end if;
  if v_delete_started_at is null then
    return jsonb_build_object('status', 'protected', 'reason', 'delete_stage_unverified');
  end if;
  if v_delete_started_at > clock_timestamp() - interval '5 minutes' then
    return jsonb_build_object('status', 'in_progress', 'reason', 'delete_grace_period');
  end if;
  if v_recovery_until > clock_timestamp() then
    return jsonb_build_object('status', 'in_progress', 'reason', 'recovery_lease_active');
  end if;

  v_recovery_token := gen_random_uuid();
  update public.project_draft_asset_cleanup_claims
  set recovery_token = v_recovery_token,
      recovery_lease_expires_at = clock_timestamp() + interval '5 minutes',
      last_recovery_at = clock_timestamp(),
      recovery_attempts = recovery_attempts + 1
  where storage_path = p_storage_path
    and claim_token = p_claim_token
    and claimed_by = p_admin_id
    and claim_state = 'deleting';

  if not found then
    return jsonb_build_object('status', 'error', 'reason', 'claim_state_changed');
  end if;
  return jsonb_build_object('status', 'recover_delete', 'recovery_token', v_recovery_token);
end;
$$;

create or replace function public.complete_project_draft_asset_cleanup_recovery(
  p_storage_path text,
  p_claim_token uuid,
  p_recovery_token uuid,
  p_admin_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_claim_state text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.user_roles r
    where r.user_id = p_admin_id
      and r.role = 'admin'
  ) then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_storage_path, 0));

  select c.claim_state into v_claim_state
  from public.project_draft_asset_cleanup_claims c
  where c.storage_path = p_storage_path
    and c.claim_token = p_claim_token
    and c.claimed_by = p_admin_id
    and (
      c.claim_state = 'deleted'
      or (
        c.claim_state = 'deleting'
        and c.recovery_token = p_recovery_token
      )
    )
  for update;
  if not found then
    return false;
  end if;

  if exists (
    select 1 from public.project_drafts d
    where d.cover_private_path = p_storage_path
  ) or exists (
    select 1 from public.project_draft_images i
    where i.private_path = p_storage_path
  ) or exists (
    select 1 from public.project_draft_asset_leases l
    where l.storage_path = p_storage_path
      and l.expires_at > clock_timestamp()
  ) then
    return false;
  end if;

  if v_claim_state = 'deleted' then
    return true;
  end if;

  update public.project_draft_asset_cleanup_claims
  set claim_state = 'deleted',
      recovery_lease_expires_at = null
  where storage_path = p_storage_path
    and claim_token = p_claim_token
    and claimed_by = p_admin_id
    and claim_state = 'deleting'
    and recovery_token = p_recovery_token;
  return found;
end;
$$;

create or replace function public.release_project_draft_asset_cleanup_claim(
  p_storage_path text,
  p_claim_token uuid,
  p_admin_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.user_roles r
    where r.user_id = p_admin_id
      and r.role = 'admin'
  ) then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_storage_path, 0));

  if exists (
    select 1 from public.project_drafts d
    where d.cover_private_path = p_storage_path
  ) or exists (
    select 1 from public.project_draft_images i
    where i.private_path = p_storage_path
  ) or exists (
    select 1 from public.project_draft_asset_leases l
    where l.storage_path = p_storage_path
      and l.expires_at > clock_timestamp()
  ) then
    return false;
  end if;

  delete from public.project_draft_asset_cleanup_claims c
  where c.storage_path = p_storage_path
    and c.claim_token = p_claim_token
    and c.claimed_by = p_admin_id
    and c.claim_state = 'claimed';

  return found;
end;
$$;

revoke all on function public.project_draft_asset_cleanup_ready()
  from public, anon, authenticated;
revoke all on function public.claim_project_draft_asset_cleanup(text, uuid)
  from public, anon, authenticated;
revoke all on function public.validate_project_draft_asset_cleanup_claim(text, uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.begin_project_draft_asset_cleanup_delete(text, uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.complete_project_draft_asset_cleanup_delete(text, uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.list_project_draft_asset_cleanup_claims(uuid, text, integer)
  from public, anon, authenticated;
revoke all on function public.recover_project_draft_asset_cleanup_claim(text, uuid, uuid, boolean, timestamptz)
  from public, anon, authenticated;
revoke all on function public.complete_project_draft_asset_cleanup_recovery(text, uuid, uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.release_project_draft_asset_cleanup_claim(text, uuid, uuid)
  from public, anon, authenticated;

grant execute on function public.project_draft_asset_cleanup_ready()
  to service_role;
grant execute on function public.claim_project_draft_asset_cleanup(text, uuid)
  to service_role;
grant execute on function public.validate_project_draft_asset_cleanup_claim(text, uuid, uuid)
  to service_role;
grant execute on function public.begin_project_draft_asset_cleanup_delete(text, uuid, uuid)
  to service_role;
grant execute on function public.complete_project_draft_asset_cleanup_delete(text, uuid, uuid)
  to service_role;
grant execute on function public.list_project_draft_asset_cleanup_claims(uuid, text, integer)
  to service_role;
grant execute on function public.recover_project_draft_asset_cleanup_claim(text, uuid, uuid, boolean, timestamptz)
  to service_role;
grant execute on function public.complete_project_draft_asset_cleanup_recovery(text, uuid, uuid, uuid)
  to service_role;
grant execute on function public.release_project_draft_asset_cleanup_claim(text, uuid, uuid)
  to service_role;

-- Preserve the existing frontend call permissions after replacing the reserve RPC.
revoke all on function public.reserve_project_draft_asset_lease(uuid, text)
  from public, anon, authenticated;
grant execute on function public.reserve_project_draft_asset_lease(uuid, text)
  to authenticated;
revoke all on function public.renew_project_draft_asset_lease(uuid, text)
  from public, anon, authenticated;
grant execute on function public.renew_project_draft_asset_lease(uuid, text)
  to authenticated;
revoke all on function public.release_project_draft_asset_lease(uuid, text)
  from public, anon, authenticated;
grant execute on function public.release_project_draft_asset_lease(uuid, text)
  to authenticated;

commit;
