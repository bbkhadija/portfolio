-- Atomic database publication for project drafts.
-- Private assets are copied by the publish-project-draft Edge Function before
-- this transaction. This migration never deletes Storage objects or source rows.

begin;

do $$
declare
  v_table text;
  v_column text;
  v_expected_type text;
  v_actual_type text;
begin
  if to_regclass('public.project_drafts') is null
    or to_regclass('public.project_draft_images') is null
    or to_regclass('public.projects') is null
    or to_regclass('public.project_images') is null
    or to_regclass('public.project_publication_receipts') is null then
    raise exception 'The project draft, project, image, and publication receipt tables must exist';
  end if;

  for v_table, v_column, v_expected_type in
    select * from (values
      ('project_drafts', 'id', 'uuid'),
      ('project_drafts', 'project_id', 'uuid'),
      ('project_drafts', 'created_by', 'uuid'),
      ('project_drafts', 'draft_version', 'integer'),
      ('project_drafts', 'slug', 'text'),
      ('project_drafts', 'title', 'text'),
      ('project_drafts', 'title_en', 'text'),
      ('project_drafts', 'category', 'text'),
      ('project_drafts', 'category_en', 'text'),
      ('project_drafts', 'project_type', 'text'),
      ('project_drafts', 'cover_source', 'text'),
      ('project_drafts', 'cover_url', 'text'),
      ('project_drafts', 'cover_private_path', 'text'),
      ('project_drafts', 'base_updated_at', 'timestamp with time zone'),
      ('project_drafts', 'base_project_snapshot', 'jsonb'),
      ('project_drafts', 'base_gallery_snapshot', 'jsonb'),
      ('project_draft_images', 'id', 'uuid'),
      ('project_draft_images', 'draft_id', 'uuid'),
      ('project_draft_images', 'source_kind', 'text'),
      ('project_draft_images', 'published_image_id', 'uuid'),
      ('project_draft_images', 'private_path', 'text'),
      ('project_draft_images', 'external_url', 'text'),
      ('project_draft_images', 'alt', 'text'),
      ('project_draft_images', 'alt_en', 'text'),
      ('project_draft_images', 'sort_order', 'integer'),
      ('projects', 'id', 'uuid'),
      ('projects', 'slug', 'text'),
      ('projects', 'title', 'text'),
      ('projects', 'title_en', 'text'),
      ('projects', 'category', 'text'),
      ('projects', 'category_en', 'text'),
      ('projects', 'project_type', 'text'),
      ('projects', 'short_description', 'text'),
      ('projects', 'short_description_en', 'text'),
      ('projects', 'period', 'text'),
      ('projects', 'period_en', 'text'),
      ('projects', 'cover_url', 'text'),
      ('projects', 'presentation', 'text'),
      ('projects', 'presentation_en', 'text'),
      ('projects', 'context', 'text'),
      ('projects', 'context_en', 'text'),
      ('projects', 'problem', 'text'),
      ('projects', 'problem_en', 'text'),
      ('projects', 'objectives', 'text'),
      ('projects', 'objectives_en', 'text'),
      ('projects', 'role', 'text'),
      ('projects', 'role_en', 'text'),
      ('projects', 'approach', 'text'),
      ('projects', 'approach_en', 'text'),
      ('projects', 'tools', 'text'),
      ('projects', 'tools_en', 'text'),
      ('projects', 'achievements', 'text'),
      ('projects', 'achievements_en', 'text'),
      ('projects', 'results', 'text'),
      ('projects', 'results_en', 'text'),
      ('projects', 'external_url', 'text'),
      ('projects', 'sort_order', 'integer'),
      ('projects', 'published', 'boolean'),
      ('project_images', 'id', 'uuid'),
      ('project_images', 'project_id', 'uuid'),
      ('project_images', 'url', 'text'),
      ('project_images', 'path', 'text'),
      ('project_images', 'alt', 'text'),
      ('project_images', 'alt_en', 'text'),
      ('project_images', 'sort_order', 'integer'),
      ('project_publication_receipts', 'request_id', 'uuid'),
      ('project_publication_receipts', 'draft_id', 'uuid'),
      ('project_publication_receipts', 'draft_version', 'integer'),
      ('project_publication_receipts', 'project_id', 'uuid'),
      ('project_publication_receipts', 'project_slug', 'text'),
      ('project_publication_receipts', 'published_by', 'uuid'),
      ('project_publication_receipts', 'published_at', 'timestamp with time zone')
    ) as required(table_name, column_name, expected_type)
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
    if v_actual_type <> v_expected_type then
      raise exception
        'Incompatible type for public.%.%: expected %, found %',
        v_table, v_column, v_expected_type, v_actual_type;
    end if;
  end loop;

  if to_regclass('public.project_publication_receipts_draft_version_uidx') is null
    or to_regclass('public.project_drafts_project_uidx') is null then
    raise exception 'The draft publication uniqueness indexes are missing';
  end if;
  if exists (
    select 1
    from public.project_publication_receipts r
    left join public.projects p on p.id = r.project_id
    where p.id is null
  ) then
    raise exception 'A publication receipt refers to a missing project';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_constraint c
    where c.conrelid = 'public.project_draft_images'::regclass
      and c.conname = 'project_draft_images_published_image_id_fkey'
      and c.contype = 'f'
      and c.condeferrable
      and c.condeferred
  ) then
    raise exception 'The deferred published-image foreign key is missing or incompatible';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'project_drafts'
      and t.tgname in ('project_drafts_track_changes', 'project_drafts_initialize_gallery')
      and t.tgenabled in ('O', 'A')
      and not t.tgisinternal
    group by c.oid
    having count(distinct t.tgname) = 2
  ) or not exists (
    select 1
    from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'project_draft_images'
      and t.tgname in ('project_draft_images_validate', 'project_draft_images_touch_parent')
      and t.tgenabled in ('O', 'A')
      and not t.tgisinternal
    group by c.oid
    having count(distinct t.tgname) = 2
  ) then
    raise exception 'The confirmed project draft triggers are missing or disabled';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_class
    where oid = 'public.project_images'::regclass
      and relrowsecurity
  ) or not exists (
    select 1 from pg_catalog.pg_policy
    where polrelid = 'public.project_images'::regclass
      and polname = 'public reads images of published'
      and polcmd = 'r'
  ) then
    raise exception 'The project image RLS policy is missing or incompatible';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_attribute
    where attrelid = 'public.project_images'::regclass
      and attname = 'is_visible'
      and attnum > 0
      and not attisdropped
      and atttypid <> 'boolean'::regtype
  ) then
    raise exception 'project_images.is_visible exists with an incompatible type';
  end if;
  if exists (
    select 1
    from pg_catalog.pg_attribute
    where attrelid = 'public.project_images'::regclass
      and attname = 'is_visible'
      and attnum > 0
      and not attisdropped
      and not attnotnull
  ) then
    raise exception 'project_images.is_visible exists but allows NULL values';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_attribute
    where attrelid = 'public.project_publication_receipts'::regclass
      and attname in ('project_snapshot', 'gallery_snapshot')
      and attnum > 0
      and not attisdropped
      and atttypid <> 'jsonb'::regtype
  ) then
    raise exception 'Publication receipt snapshot columns exist with incompatible types';
  end if;
end;
$$;

alter table public.project_images
  add column if not exists is_visible boolean not null default true;

alter table public.project_publication_receipts
  add column if not exists project_snapshot jsonb,
  add column if not exists gallery_snapshot jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint c
    where c.conrelid = 'public.project_publication_receipts'::regclass
      and c.conname = 'project_publication_receipts_project_id_fkey'
      and c.contype = 'f'
  ) then
    alter table public.project_publication_receipts
      add constraint project_publication_receipts_project_id_fkey
      foreign key (project_id)
      references public.projects(id)
      on delete restrict;
  end if;
end;
$$;

do $$
declare
  v_untrusted_receipts text;
begin
  select string_agg(
    format('%s (draft %s)', latest.request_id, latest.draft_id),
    ', ' order by latest.request_id
  )
  into v_untrusted_receipts
  from (
    select distinct on (r.draft_id)
      r.request_id,
      r.draft_id,
      r.project_snapshot,
      r.gallery_snapshot
    from public.project_publication_receipts r
    order by r.draft_id, r.draft_version desc, r.published_at desc
  ) latest
  where latest.project_snapshot is null
    or latest.gallery_snapshot is null;

  if v_untrusted_receipts is not null then
    raise exception
      'Cannot establish trusted publication snapshots for receipt(s): %',
      v_untrusted_receipts
      using errcode = '55000';
  end if;
end;
$$;

create table if not exists public.project_draft_publication_images (
  draft_image_id uuid primary key,
  project_id uuid not null
    references public.projects(id) on delete restrict,
  project_image_id uuid not null unique
    references public.project_images(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp()
);

alter table public.project_draft_publication_images enable row level security;
revoke all on table public.project_draft_publication_images
  from public, anon, authenticated, service_role;

grant select on public.project_publication_receipts to authenticated;

drop policy "public reads images of published" on public.project_images;
create policy "public reads images of published"
  on public.project_images
  for select to anon, authenticated
  using (
    is_visible
    and exists (
      select 1
      from public.projects p
      where p.id = project_id
        and p.published
    )
  );

create or replace function public.lock_project_gallery_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog
as $function$
declare
  v_project_id uuid;
begin
  if tg_op = 'UPDATE' and old.project_id is distinct from new.project_id then
    for v_project_id in
      select distinct ids.project_id
      from unnest(array[old.project_id, new.project_id]) as ids(project_id)
      where ids.project_id is not null
      order by ids.project_id
    loop
      perform pg_advisory_xact_lock(
        hashtextextended('project-gallery:' || v_project_id::text, 0)
      );
    end loop;
  else
    v_project_id := case when tg_op = 'DELETE' then old.project_id else new.project_id end;
    if v_project_id is not null then
      perform pg_advisory_xact_lock(
        hashtextextended('project-gallery:' || v_project_id::text, 0)
      );
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

drop trigger if exists project_images_publication_lock on public.project_images;
create trigger project_images_publication_lock
  before insert or update or delete on public.project_images
  for each row execute function public.lock_project_gallery_mutation();

create or replace function public.lock_project_publication_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog
as $function$
begin
  if old.id is distinct from new.id then
    perform pg_advisory_xact_lock(
      hashtextextended('project-gallery:' || least(old.id, new.id)::text, 0)
    );
    perform pg_advisory_xact_lock(
      hashtextextended('project-gallery:' || greatest(old.id, new.id)::text, 0)
    );
  else
    perform pg_advisory_xact_lock(
      hashtextextended('project-gallery:' || old.id::text, 0)
    );
  end if;
  return new;
end;
$function$;

drop trigger if exists projects_publication_lock on public.projects;
create trigger projects_publication_lock
  before update on public.projects
  for each row execute function public.lock_project_publication_mutation();

revoke all on function public.lock_project_gallery_mutation()
  from public, anon, authenticated, service_role;
revoke all on function public.lock_project_publication_mutation()
  from public, anon, authenticated, service_role;

create or replace function public.publish_project_draft(
  p_draft_id uuid,
  p_admin_id uuid,
  p_expected_draft_version integer,
  p_private_assets jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_draft public.project_drafts%rowtype;
  v_image public.project_draft_images%rowtype;
  v_previous_receipt public.project_publication_receipts%rowtype;
  v_project public.projects%rowtype;
  v_source_image public.project_images%rowtype;
  v_asset jsonb;
  v_cover_url text;
  v_project_id uuid;
  v_project_image_id uuid;
  v_expected_path text;
  v_expected_suffix text;
  v_private_asset_count integer := 0;
  v_receipt public.project_publication_receipts%rowtype;
  v_project_snapshot jsonb;
  v_gallery_snapshot jsonb;
  v_base_gallery_snapshot jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role required' using errcode = '42501';
  end if;
  if p_admin_id is null or not exists (
    select 1 from public.user_roles r
    where r.user_id = p_admin_id and r.role = 'admin'
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_private_assets is null or jsonb_typeof(p_private_assets) <> 'array' then
    raise exception 'Private asset manifest must be an array' using errcode = '22023';
  end if;

  select d.* into v_draft
  from public.project_drafts d
  where d.id = p_draft_id
  for update;
  if not found then
    raise exception 'Project draft not found' using errcode = 'P0002';
  end if;
  if v_draft.created_by is distinct from p_admin_id then
    raise exception 'Project draft is not owned by this administrator' using errcode = '42501';
  end if;
  if v_draft.draft_version <> p_expected_draft_version then
    raise exception 'The draft changed during publication; retry with the latest version'
      using errcode = '40001';
  end if;
  if v_draft.slug is null or v_draft.slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'The draft slug is invalid' using errcode = '22023';
  end if;
  if v_draft.title is null or btrim(v_draft.title) = ''
    or v_draft.category is null or btrim(v_draft.category) = '' then
    raise exception 'The draft title and category are required' using errcode = '22023';
  end if;

  select r.* into v_previous_receipt
  from public.project_publication_receipts r
  where r.draft_id = p_draft_id
  order by r.draft_version desc, r.published_at desc
  limit 1
  for update;

  v_project_id := v_draft.project_id;
  if v_project_id is null and found then
    v_project_id := v_previous_receipt.project_id;
  end if;

  if v_project_id is not null then
    perform pg_advisory_xact_lock(
      hashtextextended('project-gallery:' || v_project_id::text, 0)
    );
    select p.* into v_project
    from public.projects p
    where p.id = v_project_id
    for update;
    if not found then
      raise exception 'The project linked to this draft no longer exists' using errcode = 'P0002';
    end if;

    if v_previous_receipt.draft_id is not null then
      if v_previous_receipt.project_id <> v_project_id
        or v_previous_receipt.project_snapshot is null
        or v_previous_receipt.gallery_snapshot is null then
        raise exception 'The previous publication baseline is incomplete; refusing to overwrite'
          using errcode = '40001';
      end if;

      if (to_jsonb(v_project) - 'id' - 'created_at' - 'updated_at' - 'published')
        is distinct from v_previous_receipt.project_snapshot then
        raise exception 'The published project changed after its last publication'
          using errcode = '40001';
      end if;

      select coalesce(
        jsonb_agg(to_jsonb(pi) - 'created_at' order by pi.sort_order, pi.id),
        '[]'::jsonb
      ) into v_gallery_snapshot
      from public.project_images pi
      where pi.project_id = v_project_id;
      if v_gallery_snapshot is distinct from v_previous_receipt.gallery_snapshot then
        raise exception 'The published gallery changed after its last publication'
          using errcode = '40001';
      end if;
    else
      if v_draft.project_id is null
        or v_draft.base_project_snapshot is null
        or v_draft.base_gallery_snapshot is null then
        raise exception 'A baseline is required before replacing an existing project'
          using errcode = '40001';
      end if;
      if (to_jsonb(v_project) - 'id' - 'created_at' - 'updated_at' - 'published')
        is distinct from (v_draft.base_project_snapshot - 'published') then
        raise exception 'The project changed after this draft was created'
          using errcode = '40001';
      end if;

      select coalesce(
        jsonb_agg(to_jsonb(pi) - 'created_at' - 'is_visible'
          order by pi.sort_order, pi.id),
        '[]'::jsonb
      ) into v_base_gallery_snapshot
      from public.project_images pi
      where pi.project_id = v_project_id;
      if v_base_gallery_snapshot is distinct from v_draft.base_gallery_snapshot
        or exists (
          select 1 from public.project_images pi
          where pi.project_id = v_project_id and not pi.is_visible
        ) then
        raise exception 'The project gallery changed after this draft was created'
          using errcode = '40001';
      end if;
    end if;
  else
    insert into public.projects (
      slug, title, title_en, category, category_en, project_type,
      short_description, short_description_en, period, period_en, cover_url,
      presentation, presentation_en, context, context_en, problem, problem_en,
      objectives, objectives_en, role, role_en, approach, approach_en, tools,
      tools_en, achievements, achievements_en, results, results_en, external_url,
      sort_order, published
    ) values (
      v_draft.slug, v_draft.title, v_draft.title_en, v_draft.category,
      v_draft.category_en, v_draft.project_type, v_draft.short_description,
      v_draft.short_description_en, v_draft.period, v_draft.period_en, null,
      v_draft.presentation, v_draft.presentation_en, v_draft.context,
      v_draft.context_en, v_draft.problem, v_draft.problem_en, v_draft.objectives,
      v_draft.objectives_en, v_draft.role, v_draft.role_en, v_draft.approach,
      v_draft.approach_en, v_draft.tools, v_draft.tools_en, v_draft.achievements,
      v_draft.achievements_en, v_draft.results, v_draft.results_en,
      v_draft.external_url, v_draft.sort_order, false
    ) returning id into v_project_id;
  end if;

  if v_draft.cover_source = 'none' then
    if v_draft.cover_url is not null or v_draft.cover_private_path is not null then
      raise exception 'The draft cover source is inconsistent' using errcode = '22023';
    end if;
    v_cover_url := null;
  elsif v_draft.cover_source = 'url' then
    if v_draft.cover_url is null or v_draft.cover_url !~* '^https?://' then
      raise exception 'The draft cover URL is invalid' using errcode = '22023';
    end if;
    v_cover_url := v_draft.cover_url;
  elsif v_draft.cover_source = 'private' then
    select e.value into v_asset
    from jsonb_array_elements(p_private_assets) as e(value)
    where e.value->>'kind' = 'cover';
    if not found or v_asset->>'source_path' is distinct from v_draft.cover_private_path then
      raise exception 'The private cover copy is missing or stale' using errcode = '22023';
    end if;
    v_expected_path := format(
      'project-publications/%s/%s/cover',
      v_draft.id, v_draft.draft_version
    );
    v_expected_suffix := '/storage/v1/object/public/portfolio-images/' || v_expected_path;
    if v_asset->>'target_path' is distinct from v_expected_path
      or v_asset->>'public_url' !~* '^https?://'
      or right(coalesce(v_asset->>'public_url', ''), length(v_expected_suffix))
        is distinct from v_expected_suffix then
      raise exception 'The copied cover is outside the publication bucket' using errcode = '22023';
    end if;
    v_cover_url := v_asset->>'public_url';
    v_private_asset_count := v_private_asset_count + 1;
  else
    raise exception 'Unsupported draft cover source' using errcode = '22023';
  end if;

  if v_draft.project_id is null and v_previous_receipt.draft_id is not null then
    update public.projects
    set slug = v_draft.slug,
        title = v_draft.title,
        title_en = v_draft.title_en,
        category = v_draft.category,
        category_en = v_draft.category_en,
        project_type = v_draft.project_type,
        short_description = v_draft.short_description,
        short_description_en = v_draft.short_description_en,
        period = v_draft.period,
        period_en = v_draft.period_en,
        cover_url = v_cover_url,
        presentation = v_draft.presentation,
        presentation_en = v_draft.presentation_en,
        context = v_draft.context,
        context_en = v_draft.context_en,
        problem = v_draft.problem,
        problem_en = v_draft.problem_en,
        objectives = v_draft.objectives,
        objectives_en = v_draft.objectives_en,
        role = v_draft.role,
        role_en = v_draft.role_en,
        approach = v_draft.approach,
        approach_en = v_draft.approach_en,
        tools = v_draft.tools,
        tools_en = v_draft.tools_en,
        achievements = v_draft.achievements,
        achievements_en = v_draft.achievements_en,
        results = v_draft.results,
        results_en = v_draft.results_en,
        external_url = v_draft.external_url,
        sort_order = v_draft.sort_order
    where id = v_project_id;
  elsif v_draft.project_id is not null then
    update public.projects
    set slug = v_draft.slug,
        title = v_draft.title,
        title_en = v_draft.title_en,
        category = v_draft.category,
        category_en = v_draft.category_en,
        project_type = v_draft.project_type,
        short_description = v_draft.short_description,
        short_description_en = v_draft.short_description_en,
        period = v_draft.period,
        period_en = v_draft.period_en,
        cover_url = v_cover_url,
        presentation = v_draft.presentation,
        presentation_en = v_draft.presentation_en,
        context = v_draft.context,
        context_en = v_draft.context_en,
        problem = v_draft.problem,
        problem_en = v_draft.problem_en,
        objectives = v_draft.objectives,
        objectives_en = v_draft.objectives_en,
        role = v_draft.role,
        role_en = v_draft.role_en,
        approach = v_draft.approach,
        approach_en = v_draft.approach_en,
        tools = v_draft.tools,
        tools_en = v_draft.tools_en,
        achievements = v_draft.achievements,
        achievements_en = v_draft.achievements_en,
        results = v_draft.results,
        results_en = v_draft.results_en,
        external_url = v_draft.external_url,
        sort_order = v_draft.sort_order
    where id = v_project_id;
  else
    update public.projects
    set cover_url = v_cover_url
    where id = v_project_id;
  end if;

  update public.project_images
  set is_visible = false
  where project_id = v_project_id;

  for v_image in
    select i.*
    from public.project_draft_images i
    where i.draft_id = p_draft_id
    order by i.sort_order, i.id
  loop
    select m.project_image_id into v_project_image_id
    from public.project_draft_publication_images m
    where m.draft_image_id = v_image.id
    for update;

    if v_image.source_kind = 'published' then
      if v_image.published_image_id is null then
        raise exception 'A published gallery reference has no image id' using errcode = '22023';
      end if;
      select pi.* into v_source_image
      from public.project_images pi
      where pi.id = v_image.published_image_id
      for update;
      if not found or v_source_image.project_id <> v_project_id then
        raise exception 'A published image belongs to a different project' using errcode = '42501';
      end if;
      if v_project_image_id is null then
        if not exists (
          select 1 from public.project_draft_publication_images m
          where m.project_image_id = v_image.published_image_id
        ) then
          v_project_image_id := v_image.published_image_id;
        else
          insert into public.project_images (
            project_id, url, path, alt, alt_en, sort_order, is_visible
          ) values (
            v_project_id, v_source_image.url, v_source_image.path,
            v_image.alt, v_image.alt_en, v_image.sort_order, false
          ) returning id into v_project_image_id;
        end if;
      elsif v_project_image_id <> v_image.published_image_id then
        raise exception 'The published gallery mapping changed unexpectedly'
          using errcode = '40001';
      end if;
      update public.project_images
      set url = v_source_image.url,
          path = v_source_image.path,
          alt = v_image.alt,
          alt_en = v_image.alt_en,
          sort_order = v_image.sort_order,
          is_visible = true
      where id = v_project_image_id;
    elsif v_image.source_kind = 'private' then
      if v_image.private_path is null then
        raise exception 'A private gallery image path is missing' using errcode = '22023';
      end if;
      select e.value into v_asset
      from jsonb_array_elements(p_private_assets) as e(value)
      where e.value->>'kind' = 'gallery'
        and e.value->>'draft_image_id' = v_image.id::text;
      if not found or v_asset->>'source_path' is distinct from v_image.private_path then
        raise exception 'A private gallery copy is missing or stale' using errcode = '22023';
      end if;
      v_expected_path := format(
        'project-publications/%s/%s/gallery/%s',
        v_draft.id, v_draft.draft_version, v_image.id
      );
      v_expected_suffix := '/storage/v1/object/public/portfolio-images/' || v_expected_path;
      if v_asset->>'target_path' is distinct from v_expected_path
        or v_asset->>'public_url' !~* '^https?://'
        or right(coalesce(v_asset->>'public_url', ''), length(v_expected_suffix))
          is distinct from v_expected_suffix then
        raise exception 'A gallery copy is outside the publication bucket' using errcode = '22023';
      end if;
      v_private_asset_count := v_private_asset_count + 1;

      if v_project_image_id is null then
        insert into public.project_images (
          project_id, url, path, alt, alt_en, sort_order, is_visible
        ) values (
          v_project_id, v_asset->>'public_url', v_expected_path,
          v_image.alt, v_image.alt_en, v_image.sort_order, true
        ) returning id into v_project_image_id;
      else
        update public.project_images
        set url = v_asset->>'public_url',
            path = v_expected_path,
            alt = v_image.alt,
            alt_en = v_image.alt_en,
            sort_order = v_image.sort_order,
            is_visible = true
        where id = v_project_image_id
          and project_id = v_project_id;
        if not found then
          raise exception 'The private gallery mapping points to another project'
            using errcode = '42501';
        end if;
      end if;
    elsif v_image.source_kind = 'external' then
      if v_image.external_url is null or v_image.external_url !~* '^https?://' then
        raise exception 'An external gallery URL is invalid' using errcode = '22023';
      end if;
      if v_project_image_id is null then
        insert into public.project_images (
          project_id, url, path, alt, alt_en, sort_order, is_visible
        ) values (
          v_project_id, v_image.external_url, null, v_image.alt,
          v_image.alt_en, v_image.sort_order, true
        ) returning id into v_project_image_id;
      else
        update public.project_images
        set url = v_image.external_url,
            path = null,
            alt = v_image.alt,
            alt_en = v_image.alt_en,
            sort_order = v_image.sort_order,
            is_visible = true
        where id = v_project_image_id
          and project_id = v_project_id;
        if not found then
          raise exception 'The external gallery mapping points to another project'
            using errcode = '42501';
        end if;
      end if;
    else
      raise exception 'Unsupported gallery image source' using errcode = '22023';
    end if;

    insert into public.project_draft_publication_images (
      draft_image_id, project_id, project_image_id
    ) values (
      v_image.id, v_project_id, v_project_image_id
    )
    on conflict (draft_image_id) do update
      set project_id = excluded.project_id,
          project_image_id = excluded.project_image_id;
  end loop;

  if jsonb_array_length(p_private_assets) <> v_private_asset_count then
    raise exception 'The private asset manifest does not match the draft'
      using errcode = '22023';
  end if;

  update public.projects
  set published = true
  where id = v_project_id;

  select to_jsonb(p) - 'id' - 'created_at' - 'updated_at' - 'published'
    into v_project_snapshot
  from public.projects p
  where p.id = v_project_id;
  select coalesce(
    jsonb_agg(to_jsonb(pi) - 'created_at' order by pi.sort_order, pi.id),
    '[]'::jsonb
  ) into v_gallery_snapshot
  from public.project_images pi
  where pi.project_id = v_project_id;

  select r.* into v_receipt
  from public.project_publication_receipts r
  where r.draft_id = p_draft_id
    and r.draft_version = v_draft.draft_version
  for update;
  if found then
    update public.project_publication_receipts
    set project_id = v_project_id,
        project_slug = v_draft.slug,
        published_by = p_admin_id,
        published_at = clock_timestamp(),
        project_snapshot = v_project_snapshot,
        gallery_snapshot = v_gallery_snapshot
    where request_id = v_receipt.request_id
    returning * into v_receipt;
  else
    insert into public.project_publication_receipts (
      request_id, draft_id, draft_version, project_id, project_slug,
      published_by, published_at, project_snapshot, gallery_snapshot
    ) values (
      gen_random_uuid(), p_draft_id, v_draft.draft_version, v_project_id,
      v_draft.slug, p_admin_id, clock_timestamp(), v_project_snapshot,
      v_gallery_snapshot
    ) returning * into v_receipt;
  end if;

  return jsonb_build_object(
    'request_id', v_receipt.request_id,
    'draft_id', v_receipt.draft_id,
    'draft_version', v_receipt.draft_version,
    'project_id', v_receipt.project_id,
    'project_slug', v_receipt.project_slug,
    'published_by', v_receipt.published_by,
    'published_at', v_receipt.published_at
  );
end;
$function$;

create or replace function public.set_project_published(
  p_project_id uuid,
  p_published boolean
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_project_id is null or p_published is null then
    raise exception 'Project and publication status are required' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('project-gallery:' || p_project_id::text, 0)
  );
  update public.projects
  set published = p_published
  where id = p_project_id;
  if not found then
    raise exception 'Project not found' using errcode = 'P0002';
  end if;
  return true;
end;
$function$;

revoke all on function public.publish_project_draft(uuid, uuid, integer, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.publish_project_draft(uuid, uuid, integer, jsonb)
  to service_role;

revoke all on function public.set_project_published(uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.set_project_published(uuid, boolean)
  to authenticated;

commit;
