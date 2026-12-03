-- Verify the existing project_drafts_track_changes trigger enforces creator
-- ownership before requiring created_by for all rows.
-- Existing created_by values are never backfilled or replaced by this migration.
-- Manually verify every non-NULL historical value against trusted ownership records:
-- the database cannot infer who originally created an existing draft.

begin;

do $$
declare
  v_function_source text;
begin
  select p.prosrc
    into v_function_source
  from pg_catalog.pg_trigger t
  join pg_catalog.pg_class c
    on c.oid = t.tgrelid
  join pg_catalog.pg_namespace table_ns
    on table_ns.oid = c.relnamespace
  join pg_catalog.pg_proc p
    on p.oid = t.tgfoid
  join pg_catalog.pg_namespace function_ns
    on function_ns.oid = p.pronamespace
  where t.tgname = 'project_drafts_track_changes'
    and table_ns.nspname = 'public'
    and c.relname = 'project_drafts'
    and function_ns.nspname = 'public'
    and p.proname = 'track_project_draft_changes'
    and not t.tgisinternal
    and t.tgenabled in ('O', 'A')
    and t.tgtype::integer = 23;

  if not found then
    raise exception
      'Expected enabled BEFORE ROW INSERT OR UPDATE trigger project_drafts_track_changes on public.project_drafts was not found';
  end if;

  if v_function_source !~* '(?s)if\s*\(?\s*tg_op\s*=\s*''insert''\s*\)?\s*then.*?new\.created_by\s*:=\s*auth\.uid\(\)'
     or (
       v_function_source !~* '(?s)(if|elsif)\s*\(?\s*tg_op\s*=\s*''update''\s*\)?\s*then.*?new\.created_by\s*:=\s*old\.created_by'
       and v_function_source !~* '(?s)if\s*\(?\s*tg_op\s*=\s*''insert''\s*\)?\s*then.*?else.*?new\.created_by\s*:=\s*old\.created_by'
     ) then
    raise exception
      'public.track_project_draft_changes() must set NEW.created_by from auth.uid() on INSERT and preserve OLD.created_by on UPDATE';
  end if;

  if exists (
    select 1
    from public.project_drafts
    where created_by is null
  ) then
    raise exception
      'project_drafts contains NULL created_by values; verify each original owner before applying this migration';
  end if;
end;
$$;

alter table public.project_drafts
  alter column created_by set not null;

commit;
