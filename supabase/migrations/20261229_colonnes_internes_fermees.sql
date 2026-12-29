-- La recherche n'ordonne plus par points.
do $m$
declare d text := pg_get_functiondef('public.rechercher_entreprises'::regproc);
begin
  d := replace(replace(d, 'c.logo_url, c.score,', 'c.logo_url,'), 'ressemblance desc, score desc nulls last, name', 'ressemblance desc, name');
  execute d;
end $m$;

-- Points, notes et identifiants Stripe : lisibles par personne avec la clé
-- publique du site. À appliquer APRÈS le déploiement du code du 29 décembre.
revoke select (score, profile_score, avg_rating, review_count, avg_salary_chf, stripe_customer_id, stripe_subscription_id)
  on public.companies from anon, authenticated;
