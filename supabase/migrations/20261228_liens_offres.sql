-- L'état du lien de chaque offre : ouverte, disparue, ou sans réponse.
-- La liste officielle d'un employeur garde parfois une offre dont la page
-- n'existe plus. Table à part : écrire 17 000 dates par jour dans job_offers
-- remplirait le journal d'administration.
create table if not exists public.liens_offres (
  offre_id uuid primary key references public.job_offers(id) on delete cascade,
  url text not null,
  etat text not null check (etat in ('ouverte', 'disparue', 'inconnue')),
  http smallint,
  -- Lectures « disparue » d'affilée. À deux, l'offre est retirée du site.
  echecs smallint not null default 0,
  verifie_le timestamptz not null default now(),
  ouverte_le timestamptz
);
alter table public.liens_offres enable row level security;
revoke all on public.liens_offres from public, anon, authenticated;
grant select, insert, update, delete on public.liens_offres to service_role;

-- Le prochain lot à ouvrir : d'abord les disparues à confirmer (une heure
-- après), puis les plus anciennes. Au plus `par_site` offres par serveur.
-- Une offre retirée pour lien mort est retentée tous les trois jours, un mois.
create or replace function public.offres_a_verifier(lot integer default 4000, par_site integer default 700)
returns table (id uuid, url text, titre text, company_id uuid, active boolean, echecs smallint)
language sql stable security invoker set search_path = '' as $$
  with c as (
    select j.id, j.apply_url, j.title, j.company_id, j.is_active, coalesce(l.echecs, 0)::smallint as echecs, l.verifie_le,
      case when l.echecs = 1 and j.is_active then 0 else 1 end as rang,
      split_part(j.apply_url, '/', 3) as site
    from public.job_offers j
    left join public.liens_offres l on l.offre_id = j.id
    where j.source is not null and j.apply_url ~ '^https?://' and (
      (j.is_active and (l.offre_id is null or l.url <> j.apply_url or l.verifie_le < now() - case when l.echecs = 1 then interval '1 hour' else interval '16 hours' end))
      or (not j.is_active and l.echecs >= 2 and l.verifie_le < now() - interval '3 days' and coalesce(l.ouverte_le, l.verifie_le) > now() - interval '30 days')
    )
  ), n as (
    select c.*, row_number() over (partition by site order by rang, verifie_le nulls first) as k from c
  )
  select n.id, n.apply_url, n.title, n.company_id, n.is_active, n.echecs from n
  where n.k <= par_site order by n.rang, n.verifie_le nulls first limit lot;
$$;
revoke all on function public.offres_a_verifier(integer, integer) from public, anon, authenticated;
grant execute on function public.offres_a_verifier(integer, integer) to service_role;
