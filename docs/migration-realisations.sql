-- Migration additive pour la rubrique « Réalisations ».
-- À exécuter manuellement après le schéma initial de docs/supabase-setup.sql.
-- Cette migration ne téléverse aucun fichier et ne modifie aucune politique existante.

begin;

create table if not exists public.portfolio_achievements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  category text not null check (category in ('Affiche', 'Logo')),
  image_url text not null,
  storage_path text,
  alt text,
  sort_order int not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists portfolio_achievements_public_order_idx
  on public.portfolio_achievements (published, category, sort_order);

grant select on public.portfolio_achievements to anon, authenticated;
grant insert, update, delete on public.portfolio_achievements to authenticated;

alter table public.portfolio_achievements enable row level security;

drop policy if exists "public reads published portfolio achievements" on public.portfolio_achievements;
create policy "public reads published portfolio achievements"
  on public.portfolio_achievements for select to anon, authenticated
  using (published);

drop policy if exists "admins manage portfolio achievements" on public.portfolio_achievements;
create policy "admins manage portfolio achievements"
  on public.portfolio_achievements for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

insert into public.portfolio_achievements
  (id, title, category, image_url, storage_path, alt, sort_order, published)
values
  ('00000000-0000-4000-8000-000000000001', 'Affiche 1', 'Affiche', '/images/affiche/imgAffiche1.jpg', null, 'Reproduction d''affiche 1', 1, true),
  ('00000000-0000-4000-8000-000000000002', 'Affiche 2', 'Affiche', '/images/affiche/imgAffiche2.jpg', null, 'Reproduction d''affiche 2', 2, true),
  ('00000000-0000-4000-8000-000000000003', 'Affiche 3', 'Affiche', '/images/affiche/imgAffiche3.jpg', null, 'Reproduction d''affiche 3', 3, true),
  ('00000000-0000-4000-8000-000000000004', 'Affiche 4', 'Affiche', '/images/affiche/imgAffiche4.jpg', null, 'Reproduction d''affiche 4', 4, true),
  ('00000000-0000-4000-8000-000000000005', 'Affiche 5', 'Affiche', '/images/affiche/imgAffiche5.jpg', null, 'Reproduction d''affiche 5', 5, true),
  ('00000000-0000-4000-8000-000000000006', 'Affiche 6', 'Affiche', '/images/affiche/imgAffiche6.jpg', null, 'Reproduction d''affiche 6', 6, true),
  ('00000000-0000-4000-8000-000000000007', 'Affiche 7', 'Affiche', '/images/affiche/imgAffiche7.jpg', null, 'Reproduction d''affiche 7', 7, true),
  ('00000000-0000-4000-8000-000000000008', 'Affiche 8', 'Affiche', '/images/affiche/imgAffiche8.jpg', null, 'Reproduction d''affiche 8', 8, true),
  ('00000000-0000-4000-8000-000000000009', 'Affiche 9', 'Affiche', '/images/affiche/imgAffiche9.jpg', null, 'Reproduction d''affiche 9', 9, true),
  ('00000000-0000-4000-8000-000000000010', 'Logo 1', 'Logo', '/images/logo/imglogo1.png', null, 'Reproduction de logo 1', 1, true),
  ('00000000-0000-4000-8000-000000000011', 'Logo 2', 'Logo', '/images/logo/imglogo2.png', null, 'Reproduction de logo 2', 2, true),
  ('00000000-0000-4000-8000-000000000012', 'Logo 3', 'Logo', '/images/logo/Iimglogo3.png', null, 'Reproduction de logo 3', 3, true),
  ('00000000-0000-4000-8000-000000000013', 'Logo 4', 'Logo', '/images/logo/imglogo4.png', null, 'Reproduction de logo 4', 4, true),
  ('00000000-0000-4000-8000-000000000014', 'Logo 5', 'Logo', '/images/logo/imglogo5.png', null, 'Reproduction de logo 5', 5, true),
  ('00000000-0000-4000-8000-000000000015', 'Logo 6', 'Logo', '/images/logo/imglogo6.png', null, 'Reproduction de logo 6', 6, true)
on conflict (id) do nothing;

commit;
