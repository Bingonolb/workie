-- Plan du site : toutes les offres ouvertes des secteurs en ligne, en une lecture.
-- Par pages de 1000, la vue était relue en entier à chaque page (14 x 3 s) :
-- le plan expirait et chargeait la base. Lecture seule, service_role uniquement.
create or replace function public.plan_offres()
returns jsonb
language sql
stable
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_array(o.id, o.company_id, o.title, o.langue, o.created_at, c.name) order by o.id), '[]'::jsonb)
  from offres_explorer o
  join companies c on c.id = o.company_id
  where c.sector in (select secteur from secteurs_en_ligne);
$$;
revoke all on function public.plan_offres() from public, anon, authenticated;
grant execute on function public.plan_offres() to service_role;
