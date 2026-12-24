-- Offres ouvertes par ville et par metier, pour les pages /emploi/{ville} et
-- /emploi/metier/{metier}[/{canton}]. Memes regles que compter_offres_par_zone.
create or replace function public.compter_offres_villes_metiers(avec_synchro boolean default true)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  with o as (
    select case when j.location = 'Winterthur' then 'Winterthour' when j.location in ('Rapperswil', 'Jona') then 'Rapperswil-Jona' else j.location end as ville,
      j.canton, j.metier, j.company_id
    from public.job_offers j
    join public.companies c on c.id = j.company_id
    where j.is_active
      and (j.expires_at is null or j.expires_at > now())
      and not c.masquee
      and c.sector in (select s.secteur from public.secteurs_en_ligne s)
      and (j.source is null or (avec_synchro and octet_length(coalesce(j.description, '')) >= 40))
  )
  select jsonb_build_object(
    'villes', (select coalesce(jsonb_agg(v), '[]') from (
      select ville, canton, count(*) n, count(distinct company_id) employeurs
      from o where ville is not null and canton is not null group by 1, 2 having count(*) >= 12) v),
    'metiers', (select coalesce(jsonb_agg(m), '[]') from (
      select metier, canton, count(*) n, count(distinct company_id) employeurs
      from o where metier is not null and metier <> 'autres' and canton is not null group by 1, 2 having count(*) >= 20
      union all
      select metier, null, count(*), count(distinct company_id)
      from o where metier is not null and metier <> 'autres' group by 1 having count(*) >= 20) m)
  );
$$;
revoke all on function public.compter_offres_villes_metiers(boolean) from public, anon, authenticated;
grant execute on function public.compter_offres_villes_metiers(boolean) to service_role;
