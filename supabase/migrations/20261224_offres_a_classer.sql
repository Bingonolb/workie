-- Les titres d'offres ouvertes, groupés, à classer par métier côté site
-- (compterPostes, src/lib/postes.ts). Remplace compter_offres_postes, qui
-- comparait 90 motifs à 13 000 titres dans la base et la saturait.
create or replace function public.offres_a_classer(avec_synchro boolean default true)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  -- Un groupe par titre, contrat, canton et employeur : [titre, contrat, canton, employeur, nombre].
  select coalesce(jsonb_agg(jsonb_build_array(titre_norm, contract_type, canton, company_id, n)), '[]') from (
    select j.titre_norm, j.contract_type, j.canton, j.company_id, count(*) as n
    from public.job_offers j
    join public.companies c on c.id = j.company_id
    where j.is_active
      and (j.expires_at is null or j.expires_at > now())
      and not c.masquee
      and c.sector in (select s.secteur from public.secteurs_en_ligne s)
      and (j.source is null or (avec_synchro and octet_length(coalesce(j.description, '')) >= 40))
    group by 1, 2, 3, 4
  ) x;
$$;
revoke all on function public.offres_a_classer(boolean) from public, anon, authenticated;
grant execute on function public.offres_a_classer(boolean) to service_role;

-- Les autres offres du même employeur, en bas de chaque page d'offre : 0,3 s
-- par page sans cet index.
create index if not exists idx_job_offers_voisines on public.job_offers (company_id, is_active, id);
