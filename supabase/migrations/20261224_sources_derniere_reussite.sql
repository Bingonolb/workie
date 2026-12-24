-- Date de la dernière lecture réussie : après 7 jours sans succès, les offres
-- de l'employeur sont retirées (moteur.mjs, fermerPerimees). Le compte part
-- d'aujourd'hui pour les sources déjà en erreur, dont la date est inconnue.
alter table public.sources_offres add column if not exists derniere_reussite timestamptz;
update public.sources_offres
set derniere_reussite = case when derniere_erreur is null then derniere_synchro else now() end
where derniere_reussite is null;
