-- Pro Max, première version : recevoir des candidatures sur Workie.
--
-- Tout passe par le serveur (clé de service) après des contrôles explicites :
-- aucun droit pour anon ni authenticated, ni sur les tables ni sur le
-- stockage. Un CV ne se lit que par un lien signé de quelques minutes, créé
-- par le serveur pour le candidat lui-même ou pour l'entreprise visée.

-- Les entreprises pilotes : celles qui reçoivent les candidatures sur Workie.
create table if not exists public.candidatures_ouvertes (
  company_id uuid primary key references public.companies(id) on delete cascade,
  depuis timestamptz not null default now()
);

create table if not exists public.candidatures (
  id uuid primary key default gen_random_uuid(),
  offre_id uuid not null references public.job_offers(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  candidat_id uuid not null references auth.users(id) on delete cascade,
  prenom text not null check (char_length(prenom) between 1 and 80),
  nom text not null check (char_length(nom) between 1 and 80),
  email text not null check (char_length(email) between 3 and 254),
  telephone text check (telephone is null or char_length(telephone) <= 40),
  message text check (message is null or char_length(message) <= 2000),
  cv_chemin text not null,
  cv_nom text not null check (char_length(cv_nom) <= 200),
  cv_taille integer not null check (cv_taille > 0 and cv_taille <= 5242880),
  etape text not null default 'recue' check (etape in ('recue', 'examen', 'entretien', 'retenue', 'non_retenue')),
  langue text not null default 'fr',
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  -- Une seule candidature par personne et par offre.
  unique (offre_id, candidat_id)
);

create index if not exists candidatures_company_idx on public.candidatures (company_id, cree_le desc);
create index if not exists candidatures_candidat_idx on public.candidatures (candidat_id, cree_le desc);
create index if not exists candidatures_maj_idx on public.candidatures (maj_le);

alter table public.candidatures enable row level security;
alter table public.candidatures_ouvertes enable row level security;
revoke all on public.candidatures from public, anon, authenticated;
revoke all on public.candidatures_ouvertes from public, anon, authenticated;
grant all on public.candidatures to service_role;
grant all on public.candidatures_ouvertes to service_role;

-- Stockage privé des CV : PDF seulement, 5 Mo au plus. Aucune règle d'accès
-- pour les comptes : seul le serveur y lit et y écrit.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cv', 'cv', false, 5242880, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['application/pdf'];

-- Les CV restés seuls (candidature effacée par cascade : offre, fiche ou
-- compte supprimés). La tâche de nuit les retire du stockage.
create or replace function public.cv_orphelins(p_limite int default 500)
returns setof text
language sql
security definer
set search_path = ''
as $$
  select o.name from storage.objects o
  where o.bucket_id = 'cv'
    and o.created_at < now() - interval '1 day'
    and not exists (select 1 from public.candidatures c where c.cv_chemin = o.name)
  limit greatest(1, least(p_limite, 1000));
$$;
revoke all on function public.cv_orphelins(int) from public, anon, authenticated;
grant execute on function public.cv_orphelins(int) to service_role;

-- Le refus ne part qu'une fois, même après un aller-retour d'étape.
alter table public.candidatures add column if not exists refus_envoye boolean not null default false;
