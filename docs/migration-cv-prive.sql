-- Sécurise le stockage du CV pour un projet Supabase déjà initialisé.
-- Ne supprime ni les objets du bucket ni les données de profil.

insert into storage.buckets (id, name, public) values
  ('cv', 'cv', false)
on conflict (id) do update set public = false;

revoke select on table public.profiles from public, anon;
revoke select (cv_url, cv_path) on table public.profiles from public, anon;
grant select (id, full_name, job_title, tagline, short_bio, about_intro, photo_url, email, cv_visible)
  on table public.profiles to anon;

drop policy if exists "admin reads CV files" on storage.objects;
create policy "admin reads CV files" on storage.objects for select to authenticated
  using (bucket_id = 'cv' and public.is_admin());
