-- L'ordre d'affichage des offres, préparé et indexé : montrer 24 cartes lit
-- 24 lignes, au lieu de relire et trier toutes les offres à chaque appel.
create materialized view public.offres_ordre as
select o.id,
  row_number() over (partition by o.company_id, o.langue order by o.created_at desc, o.id) as rang_entreprise,
  (('x'::text || substr(md5(o.id::text), 1, 8))::bit(32))::integer as melange,
  case o.langue when 'fr' then 1 when 'de' then 2 when 'en' then 3 when 'it' then 4 else 5 end as rang_langue_fr,
  case o.langue when 'de' then 1 when 'fr' then 2 when 'en' then 3 when 'it' then 4 else 5 end as rang_langue_de
from public.job_offers o where o.is_active;
create unique index offres_ordre_id on public.offres_ordre (id);
create index offres_ordre_fr on public.offres_ordre (rang_langue_fr, rang_entreprise, melange, id);
create index offres_ordre_de on public.offres_ordre (rang_langue_de, rang_entreprise, melange, id);
revoke all on public.offres_ordre from public, anon, authenticated;
grant select on public.offres_ordre to service_role;
analyze public.offres_ordre;

create or replace view public.offres_explorer as
select o.id, o.company_id, o.title, o.description, o.location, o.contract_type, o.salary_range, o.is_active,
  o.created_at, o.expires_at, o.apply_url, o.requirements, o.experience_level, o.work_mode, o.apply_click_count,
  o.view_count, o.missions, o.avantages, o.taux_min, o.taux_max, o.entree, o.langues, o.source, o.source_ref,
  o.synced_at, o.langue, o.titre_norm,
  r.rang_entreprise, r.melange, r.rang_langue_fr, r.rang_langue_de, o.metier
from public.job_offers o join public.offres_ordre r on r.id = o.id
where o.is_active and (o.expires_at is null or o.expires_at > now())
  and not exists (select 1 from public.companies c where c.id = o.company_id and c.masquee)
  and (o.source is null or octet_length(coalesce(o.description, ''::text)) >= 40);

-- Une offre neuve paraît donc dans Explorer au plus cinq minutes après.
select cron.schedule('rafraichir-offres-ordre', '2-59/5 * * * *', 'refresh materialized view concurrently public.offres_ordre');
select cron.unschedule('rafraichir-offres-rang');
create index if not exists companies_masquees_idx on public.companies (id) where masquee;
