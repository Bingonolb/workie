-- Plus aucun point inventé ni avis d'exemple.
--
-- score_fictif ajoutait des points de démarrage à 492 fiches. Le classement
-- public est supprimé ; l'ordre interne des fiches ne repose plus que sur des
-- gestes réels (favoris, visites, clics). Les 20 avis étaient des essais de
-- l'équipe et n'étaient plus affichés : ils sont effacés avec leurs notes.
create or replace function public.recalculer_score(p_company_id uuid)
returns void language sql security definer set search_path to 'public'
as $function$
  update companies set score =
      10 * (select count(*) from favorites      where company_id = p_company_id)
    +  1 * (select count(*) from company_views  where company_id = p_company_id)
    + 20 * (select count(*) from clics_offres   where company_id = p_company_id)
  where id = p_company_id;
$function$;

delete from public.reviews;
delete from public.score_fictif;
select public.recalculer_score(id) from public.companies;
