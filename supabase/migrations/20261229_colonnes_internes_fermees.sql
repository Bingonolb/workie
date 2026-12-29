-- La recherche n'ordonne plus par points.
do $m$
declare d text := pg_get_functiondef('public.rechercher_entreprises'::regproc);
begin
  d := replace(replace(d, 'c.logo_url, c.score,', 'c.logo_url,'), 'ressemblance desc, score desc nulls last, name', 'ressemblance desc, name');
  execute d;
end $m$;

-- Points, notes et identifiants Stripe : lisibles par personne avec la clé
-- publique du site. À appliquer APRÈS le déploiement du code du 29 décembre.
-- Un droit de lecture sur toute la table annule un retrait par colonne : on le
-- remplace donc par une liste de colonnes. Conséquence : une NOUVELLE colonne de
-- companies n'est lisible par les visiteurs qu'après un « grant select (colonne) ».
revoke select on public.companies from anon, authenticated;
grant select (id, zefix_uid, name, sector, subsector, city, canton, employee_range, description, logo_url, cover_url,
  website_url, linkedin_url, twitter_url, instagram_url, founded_year, tags, is_verified, created_at, claimed_by,
  is_subscribed, subscription_ends_at, subscription_cancel_at_period_end, description_source, cover_credit,
  cover_credit_url, cover_source, cover_query, cover_color, nom_normalise, langues, slug, masquee)
  on public.companies to anon, authenticated;
