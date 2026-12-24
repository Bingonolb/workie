-- Offres ouvertes par metier precis (« infirmier », « comptable »), en Suisse et
-- par canton. Les motifs viennent de src/lib/postes.ts. Au moins 10 offres.
create or replace function public.compter_offres_postes(motifs jsonb, avec_synchro boolean default true)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  with m as (
    select x->>'poste' as poste, x->>'re' as re, x->>'sauf' as sauf, x->>'contrat' as contrat from jsonb_array_elements(motifs) x
  ), o as materialized (
    select j.titre_norm, j.contract_type, j.canton, j.company_id
    from public.job_offers j
    join public.companies c on c.id = j.company_id
    where j.is_active
      and (j.expires_at is null or j.expires_at > now())
      and not c.masquee
      and c.sector in (select s.secteur from public.secteurs_en_ligne s)
      and (j.source is null or (avec_synchro and octet_length(coalesce(j.description, '')) >= 40))
  ), r as (
    select m.poste, o.canton, o.company_id from m
    join o on case when m.contrat is not null then o.contract_type = m.contrat
      else o.titre_norm ~ m.re and (m.sauf is null or o.titre_norm !~ m.sauf) end
  )
  select coalesce(jsonb_agg(x), '[]') from (
    select poste, canton, count(*) n, count(distinct company_id) employeurs
    from r where canton is not null group by 1, 2 having count(*) >= 10
    union all
    select poste, null, count(*), count(distinct company_id) from r group by 1 having count(*) >= 10
  ) x;
$$;
revoke all on function public.compter_offres_postes(jsonb, boolean) from public, anon, authenticated;
grant execute on function public.compter_offres_postes(jsonb, boolean) to service_role;
