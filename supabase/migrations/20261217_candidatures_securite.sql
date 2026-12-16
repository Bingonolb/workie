-- Pro Max, deuxième passe : traçabilité des CV, candidatures qui survivent
-- à la suppression d'une offre, chiffres pour l'administration.

-- 1. Une offre supprimée par l'entreprise n'emporte plus ses candidatures :
--    le candidat garde son suivi, l'entreprise garde ses dossiers. L'intitulé
--    est gardé à part pour rester lisible.
alter table public.candidatures add column if not exists offre_titre text;
update public.candidatures c set offre_titre = o.title from public.job_offers o where o.id = c.offre_id and c.offre_titre is null;
alter table public.candidatures alter column offre_id drop not null;
alter table public.candidatures drop constraint if exists candidatures_offre_id_fkey;
alter table public.candidatures add constraint candidatures_offre_id_fkey
  foreign key (offre_id) references public.job_offers(id) on delete set null;

-- 1 bis. Une lettre de motivation, facultative, à côté du CV.
alter table public.candidatures add column if not exists lettre_chemin text;
alter table public.candidatures add column if not exists lettre_nom text check (lettre_nom is null or char_length(lettre_nom) <= 200);
alter table public.candidatures add column if not exists lettre_taille integer check (lettre_taille is null or (lettre_taille > 0 and lettre_taille <= 5242880));

-- 2. Chaque ouverture d'un CV est inscrite : qui, quand, à quel titre.
--    Le candidat voit quand l'entreprise l'a lu ; un abus se retrouve.
create table if not exists public.cv_consultations (
  id bigint generated always as identity primary key,
  candidature_id uuid not null references public.candidatures(id) on delete cascade,
  lecteur_id uuid not null,
  qualite text not null check (qualite in ('candidat', 'entreprise', 'admin')),
  document text not null default 'cv' check (document in ('cv', 'lettre')),
  le timestamptz not null default now()
);
create index if not exists cv_consultations_candidature on public.cv_consultations (candidature_id, qualite, le);
create index if not exists cv_consultations_lecteur on public.cv_consultations (lecteur_id, le);
alter table public.cv_consultations enable row level security;
revoke all on public.cv_consultations from public, anon, authenticated;
grant all on public.cv_consultations to service_role;

-- 3. Les chiffres de la page d'administration Pro Max, en une lecture.
create or replace function public.stats_pro_max()
returns json
language sql
security definer
set search_path = public, storage
as $$
  select json_build_object(
    'candidatures', (select count(*) from public.candidatures),
    'semaine', (select count(*) from public.candidatures where cree_le > now() - interval '7 days'),
    'parEtape', (select coalesce(json_object_agg(etape, n), '{}'::json) from (select etape, count(*) n from public.candidatures group by etape) e),
    'fichiers', (select count(*) from storage.objects where bucket_id = 'cv'),
    'octets', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects where bucket_id = 'cv'),
    'plusAncienne', (select min(cree_le) from public.candidatures),
    'orphelins', (select count(*) from storage.objects o where o.bucket_id = 'cv'
                    and not exists (select 1 from public.candidatures c where c.cv_chemin = o.name or c.lettre_chemin = o.name)),
    'lettres', (select count(*) from public.candidatures where lettre_chemin is not null),
    'sansFichier', (select count(*) from public.candidatures c
                    where not exists (select 1 from storage.objects o where o.bucket_id = 'cv' and o.name = c.cv_chemin)),
    'lectures', (select count(*) from public.cv_consultations where le > now() - interval '7 days' and qualite <> 'candidat'),
    'pilotes', (select coalesce(json_agg(p order by p.depuis desc), '[]'::json) from (
      select co.id, co.name, co.slug, co.is_subscribed, po.depuis,
        (select count(*) from public.candidatures c where c.company_id = co.id) total,
        (select count(*) from public.candidatures c where c.company_id = co.id and c.etape = 'recue') nouvelles,
        (select max(cree_le) from public.candidatures c where c.company_id = co.id) derniere,
        (select count(*) from public.profiles pr where pr.claimed_company_id = co.id) gestionnaires,
        (select count(*) from public.job_offers j where j.company_id = co.id and j.is_active) offres
      from public.candidatures_ouvertes po join public.companies co on co.id = po.company_id) p)
  );
$$;
revoke all on function public.stats_pro_max() from public, anon, authenticated;
grant execute on function public.stats_pro_max() to service_role;

-- 4. Les fichiers restés seuls : une lettre de motivation n'est jamais
--    orpheline tant que sa candidature existe.
create or replace function public.cv_orphelins(p_limite int default 500)
returns setof text
language sql
security definer
set search_path = ''
as $$
  select o.name from storage.objects o
  where o.bucket_id = 'cv'
    and o.created_at < now() - interval '1 day'
    and not exists (select 1 from public.candidatures c where c.cv_chemin = o.name or c.lettre_chemin = o.name)
  limit greatest(1, least(p_limite, 1000));
$$;
revoke all on function public.cv_orphelins(int) from public, anon, authenticated;
grant execute on function public.cv_orphelins(int) to service_role;

-- 5. Le journal des lectures survit au retrait ou à l'effacement de la
--    candidature : il ne garde alors que qui a lu, pour quelle fiche, et quand.
alter table public.cv_consultations add column if not exists company_id uuid;
alter table public.cv_consultations alter column candidature_id drop not null;
alter table public.cv_consultations drop constraint if exists cv_consultations_candidature_id_fkey;
alter table public.cv_consultations add constraint cv_consultations_candidature_id_fkey
  foreign key (candidature_id) references public.candidatures(id) on delete set null;
create index if not exists cv_consultations_entreprise on public.cv_consultations (company_id, le);

-- 6. La première ouverture du dossier par l'entreprise, gardée sur la
--    candidature : c'est tout ce que le candidat a besoin d'en savoir.
alter table public.candidatures add column if not exists lu_le timestamptz;
