-- Nombre d'offres montrées par Explorer, pour l'accueil. Mêmes règles que la vue
-- offres_explorer, sans rang ni jointure ligne à ligne. Réservée au serveur.
create or replace function public.compter_offres_explorer(avec_synchro boolean default true)
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select count(*)::integer
  from public.job_offers o
  join public.companies c on c.id = o.company_id
  where o.is_active
    and (o.expires_at is null or o.expires_at > now())
    and not c.masquee
    and c.sector in (select secteur from public.secteurs_en_ligne)
    and (o.source is null or (avec_synchro and octet_length(coalesce(o.description, '')) >= 40));
$$;
revoke all on function public.compter_offres_explorer(boolean) from public, anon, authenticated;
grant execute on function public.compter_offres_explorer(boolean) to service_role;
