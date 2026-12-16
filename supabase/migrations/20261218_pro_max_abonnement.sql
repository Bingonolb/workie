-- Pro Max devient une formule payante (49.90 CHF par mois, 548.90 par an).
-- La table candidatures_ouvertes dit qui reçoit les candidatures sur Workie ;
-- elle retient désormais d'où vient ce droit :
--  - « pilote » : ouvert à la main par l'administration (inchangé) ;
--  - « abonnement » : payé, ouvert et fermé par l'abonnement Stripe.
-- Un abonnement qui s'arrête ne ferme jamais un pilote.
alter table public.candidatures_ouvertes
  add column if not exists origine text not null default 'pilote',
  add column if not exists stripe_subscription_id text;
alter table public.candidatures_ouvertes drop constraint if exists candidatures_ouvertes_origine_check;
alter table public.candidatures_ouvertes add constraint candidatures_ouvertes_origine_check check (origine in ('pilote', 'abonnement'));

create or replace function public.stats_pro_max()
returns json
language sql
security definer
set search_path = public, storage
as $$
  select json_build_object(
    'candidatures', (select count(*) from public.candidatures),
    'semaine', (select count(*) from public.candidatures where cree_le > now() - interval '7 days'),
    'parEtape', (select coalesce(json_object_agg(etape, n), '{}'::json) from (select etape, count(*) n from public.candidatures group by etape) e),
    'fichiers', (select count(*) from storage.objects where bucket_id = 'cv'),
    'octets', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects where bucket_id = 'cv'),
    'plusAncienne', (select min(cree_le) from public.candidatures),
    'orphelins', (select count(*) from storage.objects o where o.bucket_id = 'cv'
                    and not exists (select 1 from public.candidatures c where c.cv_chemin = o.name or c.lettre_chemin = o.name)),
    'lettres', (select count(*) from public.candidatures where lettre_chemin is not null),
    'sansFichier', (select count(*) from public.candidatures c
                    where not exists (select 1 from storage.objects o where o.bucket_id = 'cv' and o.name = c.cv_chemin)),
    'lectures', (select count(*) from public.cv_consultations where le > now() - interval '7 days' and qualite <> 'candidat'),
    'pilotes', (select coalesce(json_agg(p order by p.depuis desc), '[]'::json) from (
      select co.id, co.name, co.slug, co.is_subscribed, po.depuis, po.origine,
        (select count(*) from public.candidatures c where c.company_id = co.id) total,
        (select count(*) from public.candidatures c where c.company_id = co.id and c.etape = 'recue') nouvelles,
        (select max(cree_le) from public.candidatures c where c.company_id = co.id) derniere,
        (select count(*) from public.profiles pr where pr.claimed_company_id = co.id) gestionnaires,
        (select count(*) from public.job_offers j where j.company_id = co.id and j.is_active) offres
      from public.candidatures_ouvertes po join public.companies co on co.id = po.company_id) p)
  );
$$;
revoke all on function public.stats_pro_max() from public, anon, authenticated;
grant execute on function public.stats_pro_max() to service_role;

-- Note privée de l'entreprise sur un dossier. Jamais montrée au candidat :
-- « Mes candidatures » ne la sélectionne pas.
alter table public.candidatures add column if not exists note_interne text;
alter table public.candidatures drop constraint if exists candidatures_note_interne_check;
alter table public.candidatures add constraint candidatures_note_interne_check check (note_interne is null or char_length(note_interne) <= 2000);
