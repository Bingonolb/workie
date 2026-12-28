alter table public.liens_offres add column if not exists disparue_depuis timestamptz;
drop function if exists public.offres_a_verifier(integer, integer);
-- `site` : le serveur réel. Prospective, Umantis et Workday portent plusieurs
-- employeurs sur les mêmes machines, qui limitent le nombre de demandes.
create or replace function public.offres_a_verifier(lot integer default 4000, par_site integer default 700)
returns table (id uuid, url text, titre text, active boolean, site text, echecs smallint, url_vue text, disparue_depuis timestamptz, ouverte_le timestamptz)
language sql stable security invoker set search_path = '' as $$
  with c as (
    select j.id, j.apply_url as url, j.title, j.is_active, coalesce(l.echecs, 0)::smallint as echecs,
      l.url as url_vue, l.disparue_depuis, l.ouverte_le, l.verifie_le,
      case when l.echecs = 1 and j.is_active then 0 else 1 end as rang,
      case when j.source in ('prospective', 'umantis') then j.source
        else regexp_replace(split_part(j.apply_url, '/', 3), '^[^.]+\.(wd\d+\.myworkday)', '\1') end as site
    from public.job_offers j
    left join public.liens_offres l on l.offre_id = j.id
    where j.source is not null and j.apply_url ~ '^https?://' and (
      (j.is_active and (l.offre_id is null or l.url <> j.apply_url or l.verifie_le < now() - case when l.echecs = 1 then interval '1 hour' else interval '16 hours' end))
      or (not j.is_active and l.echecs >= 2 and l.verifie_le < now() - interval '3 days' and l.disparue_depuis > now() - interval '30 days')
    )
  ), n as (
    select c.*, row_number() over (partition by c.site order by c.rang, c.verifie_le nulls first, c.id) as k from c
  )
  select n.id, n.url, n.title, n.is_active, n.site, n.echecs, n.url_vue, n.disparue_depuis, n.ouverte_le from n
  where n.k <= par_site order by n.rang, n.verifie_le nulls first, n.id limit lot;
$$;
revoke all on function public.offres_a_verifier(integer, integer) from public, anon, authenticated;
grant execute on function public.offres_a_verifier(integer, integer) to service_role;
