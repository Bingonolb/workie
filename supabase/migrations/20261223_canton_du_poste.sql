-- Le canton où se trouve le poste, et non celui du siège de l'entreprise :
-- filtrer sur Genève montre les postes à Genève, Coop et Swisscom compris.
-- Rempli par la synchro ; rattrapage : scripts/remplir-canton-offres.mjs.
alter table public.job_offers add column if not exists canton text;
create index if not exists job_offers_canton_idx on public.job_offers (canton) where is_active;

create or replace view public.offres_explorer as
select o.id, o.company_id, o.title, o.description, o.location, o.contract_type, o.salary_range, o.is_active,
  o.created_at, o.expires_at, o.apply_url, o.requirements, o.experience_level, o.work_mode, o.apply_click_count,
  o.view_count, o.missions, o.avantages, o.taux_min, o.taux_max, o.entree, o.langues, o.source, o.source_ref,
  o.synced_at, o.langue, o.titre_norm,
  r.rang_entreprise, r.melange, r.rang_langue_fr, r.rang_langue_de, o.metier, o.canton
from public.job_offers o join public.offres_ordre r on r.id = o.id
where o.is_active and (o.expires_at is null or o.expires_at > now())
  and not exists (select 1 from public.companies c where c.id = o.company_id and c.masquee)
  and (o.source is null or octet_length(coalesce(o.description, ''::text)) >= 40);

drop function if exists public.compter_offres_par_zone(boolean);
create function public.compter_offres_par_zone(avec_synchro boolean default true)
returns table (secteur text, canton text, n integer, employeurs integer)
language sql stable security invoker set search_path = '' as $$
  select c.sector, coalesce(o.canton, ''), count(*)::integer, count(distinct c.id)::integer
  from public.job_offers o
  join public.companies c on c.id = o.company_id
  where o.is_active
    and (o.expires_at is null or o.expires_at > now())
    and not c.masquee
    and c.sector in (select s.secteur from public.secteurs_en_ligne s)
    and (o.source is null or (avec_synchro and octet_length(coalesce(o.description, '')) >= 40))
  group by 1, 2;
$$;
revoke all on function public.compter_offres_par_zone(boolean) from public, anon, authenticated;
grant execute on function public.compter_offres_par_zone(boolean) to service_role;
