-- =====================================================================
-- Portfolio Kadidiatou Souaré — installation de la base Supabase
-- À exécuter une seule fois dans Supabase → SQL Editor → New query → Run.
-- Le script est ré-exécutable (IF NOT EXISTS / ON CONFLICT).
-- =====================================================================

-- ---------- Rôles administrateur (table séparée, jamais sur le profil) ----------
do $$ begin
  create type public.app_role as enum ('admin');
exception when duplicate_object then null; end $$;

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(), 'admin')
$$;

drop policy if exists "user reads own roles" on public.user_roles;
create policy "user reads own roles" on public.user_roles for select to authenticated
  using (user_id = auth.uid());

-- ---------- Horodatage automatique ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;

-- ---------- Profil public (une seule ligne) ----------
create table if not exists public.profiles (
  id int primary key default 1 check (id = 1),
  full_name text not null default 'Kadidiatou Souaré',
  job_title text not null default 'Référente Digitale',
  professional_status text check (
    professional_status is null
    or professional_status in ('employed', 'internship', 'available', 'freelance')
  ),
  professional_status_visible boolean not null default false,
  tagline text,
  short_bio text,
  about_intro text,
  about_journey text,
  about_vision text,
  about_motivation text,
  about_values text,
  about_goals text,
  photo_url text,
  about_photo_url text,
  logo_url text,
  email text,
  phone text,
  location text,
  cv_url text,
  cv_path text,
  cv_visible boolean not null default true,
  cv_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Paramètres du site (une seule ligne) ----------
create table if not exists public.site_settings (
  id int primary key default 1 check (id = 1),
  site_title text not null default 'Kadidiatou Souaré — Référente Digitale',
  seo_description text,
  seo_keywords text,
  og_image_url text,
  show_phone boolean not null default false,
  show_cv_button boolean not null default true,
  contact_intro text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Compétences ----------
create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  category text not null default 'Outils',
  description text,
  sort_order int not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists skills_order_idx on public.skills (category, sort_order);

-- ---------- Projets ----------
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  category text not null default 'Projet',
  project_type text not null default 'personnel'
    check (project_type in ('academique','personnel','collectif','professionnel')),
  short_description text,
  period text,
  cover_url text,
  presentation text,
  context text,
  problem text,
  objectives text,
  role text,
  approach text,
  tools text,
  achievements text,
  results text,
  external_url text,
  sort_order int not null default 0,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists projects_pub_idx on public.projects (published, sort_order);

create table if not exists public.project_images (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  url text not null,
  path text,
  alt text,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists project_images_project_idx on public.project_images (project_id, sort_order);

-- ---------- Parcours ----------
create table if not exists public.educations (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  institution text,
  period text,
  description text,
  sort_order int not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.certifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  issuer text,
  date_label text,
  url text,
  description text,
  sort_order int not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.experiences (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  organization text,
  kind text not null default 'experience'
    check (kind in ('experience','stage','freelance','academique','responsabilite')),
  period text,
  description text,
  sort_order int not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Réseaux sociaux ----------
create table if not exists public.social_links (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  url text not null check (url ~ '^(https?://|mailto:)'),
  sort_order int not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Messages de contact ----------
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  email text not null check (char_length(email) <= 255 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  subject text not null check (char_length(subject) between 2 and 150),
  message text not null check (char_length(message) between 10 and 5000),
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists contact_messages_date_idx on public.contact_messages (created_at desc);

-- Anti-abus : 3 messages maximum par adresse e-mail toutes les 10 minutes, 30 par heure au total.
create or replace function public.limit_contact_messages()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.contact_messages
      where lower(email) = lower(new.email) and created_at > now() - interval '10 minutes') >= 3
     or (select count(*) from public.contact_messages where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  new.is_read := false;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists contact_messages_limit on public.contact_messages;
create trigger contact_messages_limit before insert on public.contact_messages
  for each row execute function public.limit_contact_messages();

-- ---------- Triggers updated_at ----------
do $$ declare t text; begin
  foreach t in array array['profiles','site_settings','skills','projects','educations','certifications','experiences','social_links'] loop
    execute format('drop trigger if exists %I_touch on public.%I', t, t);
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()', t, t);
  end loop;
end $$;

-- ---------- Droits d'accès (GRANT) ----------
revoke all privileges on table public.profiles from public, anon;
revoke select (cv_url, cv_path) on table public.profiles from public, anon;
grant select (
  id, full_name, job_title, professional_status, professional_status_visible,
  tagline, short_bio, about_intro, photo_url, email, cv_visible
)
  on table public.profiles to anon;
grant select on public.profiles to authenticated;
grant select on public.site_settings, public.skills, public.projects,
  public.project_images, public.educations, public.certifications, public.experiences,
  public.social_links to anon, authenticated;
grant insert, update, delete on public.profiles, public.site_settings, public.skills, public.projects,
  public.project_images, public.educations, public.certifications, public.experiences,
  public.social_links to authenticated;
grant insert on public.contact_messages to anon, authenticated;
grant select, update, delete on public.contact_messages to authenticated;
grant all on public.profiles, public.site_settings, public.skills, public.projects, public.project_images,
  public.educations, public.certifications, public.experiences, public.social_links,
  public.contact_messages to service_role;

-- ---------- Sécurité RLS ----------
alter table public.user_roles enable row level security;
alter table public.profiles enable row level security;
alter table public.site_settings enable row level security;
alter table public.skills enable row level security;
alter table public.projects enable row level security;
alter table public.project_images enable row level security;
alter table public.educations enable row level security;
alter table public.certifications enable row level security;
alter table public.experiences enable row level security;
alter table public.social_links enable row level security;
alter table public.contact_messages enable row level security;

do $$ declare t text; begin
  foreach t in array array['profiles','site_settings','skills','projects','project_images','educations','certifications','experiences','social_links','contact_messages'] loop
    execute format('drop policy if exists "admin manages" on public.%I', t);
    execute format('create policy "admin manages" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
  -- lecture publique : lignes publiées uniquement
  foreach t in array array['skills','projects','educations','certifications','experiences','social_links'] loop
    execute format('drop policy if exists "public reads published" on public.%I', t);
    execute format('create policy "public reads published" on public.%I for select to anon, authenticated using (published)', t);
  end loop;
end $$;

drop policy if exists "public reads profile" on public.profiles;
create policy "public reads profile" on public.profiles for select to anon using (true);
drop policy if exists "public reads settings" on public.site_settings;
create policy "public reads settings" on public.site_settings for select to anon, authenticated using (true);
drop policy if exists "public reads images of published" on public.project_images;
create policy "public reads images of published" on public.project_images for select to anon, authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.published));
drop policy if exists "anyone sends message" on public.contact_messages;
create policy "anyone sends message" on public.contact_messages for insert to anon, authenticated
  with check (is_read = false);

-- ---------- Stockage ----------
insert into storage.buckets (id, name, public) values
  ('portfolio-images', 'portfolio-images', true),
  ('private-documents', 'private-documents', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public) values
  ('cv', 'cv', false)
on conflict (id) do update set public = false;

drop policy if exists "admin uploads portfolio files" on storage.objects;
create policy "admin uploads portfolio files" on storage.objects for insert to authenticated
  with check (bucket_id in ('portfolio-images','cv','private-documents') and public.is_admin());
drop policy if exists "admin updates portfolio files" on storage.objects;
create policy "admin updates portfolio files" on storage.objects for update to authenticated
  using (bucket_id in ('portfolio-images','cv','private-documents') and public.is_admin());
drop policy if exists "admin deletes portfolio files" on storage.objects;
create policy "admin deletes portfolio files" on storage.objects for delete to authenticated
  using (bucket_id in ('portfolio-images','cv','private-documents') and public.is_admin());
drop policy if exists "admin reads private documents" on storage.objects;
create policy "admin reads private documents" on storage.objects for select to authenticated
  using (bucket_id = 'private-documents' and public.is_admin());
drop policy if exists "admin reads CV files" on storage.objects;
create policy "admin reads CV files" on storage.objects for select to authenticated
  using (bucket_id = 'cv' and public.is_admin());

-- ---------- Contenus de départ (sans données inventées) ----------
insert into public.profiles (id) values (1) on conflict (id) do nothing;
insert into public.site_settings (id) values (1) on conflict (id) do nothing;

insert into public.skills (name, category, sort_order)
select * from (values
  ('Stratégie digitale','Stratégie et communication',1),
  ('Communication digitale','Stratégie et communication',2),
  ('Community management','Stratégie et communication',3),
  ('Gestion de projets digitaux','Stratégie et communication',4),
  ('Création de contenu','Création et design',1),
  ('Design graphique','Création et design',2),
  ('Branding et identité visuelle','Création et design',3),
  ('Montage vidéo','Création et design',4),
  ('Photoshop','Outils',1)
) v(name, category, sort_order)
where not exists (select 1 from public.skills);

insert into public.educations (title, sort_order)
select * from (values
  ('DUT en développement web et mobile',1),
  ('Licence 3 en génie informatique',2)
) v(title, sort_order)
where not exists (select 1 from public.educations);

insert into public.certifications (title, issuer, sort_order)
select * from (values
  ('Formation et certification Sonatel Académie','Sonatel Académie',1),
  ('Certifications en marketing digital et informatique',null,2)
) v(title, issuer, sort_order)
where not exists (select 1 from public.certifications);

insert into public.projects (slug, title, category, project_type, sort_order, published) values
  ('joj-dakar-2026','Identité visuelle des JOJ Dakar 2026','Identité visuelle','academique',1,true),
  ('tok-tok','Identité visuelle de Tok Tok','Identité visuelle','academique',2,true),
  ('waslia','Agence de communication Waslia','Communication digitale','collectif',3,true),
  ('clip-setane','Montage audiovisuel du clip « Setane » d''Amadeus Boulma','Montage vidéo','academique',4,true),
  ('m-english-academy','Identité visuelle de M English Academy','Identité visuelle','professionnel',5,true),
  ('welcom-tech-deal','Welcom — Identité visuelle TECH DEAL','Identité visuelle','academique',6,true),
  ('welcom-gameflow','Welcom — Solution numérique Gameflow','Solution numérique','academique',7,true)
on conflict (slug) do nothing;

-- ---------- Dernière étape : te donner le rôle administratrice ----------
-- 1. Supabase → Authentication → Users → Add user (ton e-mail + mot de passe, cocher « Auto confirm »).
-- 2. Remplace l'adresse ci-dessous puis exécute uniquement cette ligne :
-- insert into public.user_roles (user_id, role)
--   select id, 'admin' from auth.users where email = 'TON-EMAIL@exemple.com'
--   on conflict do nothing;
