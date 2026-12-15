-- Audit du 2026-12-15, canal entreprise (revendiquer / créer).
-- Appliquée en base le 2026-12-15.

-- Essai du code de vérification : consommé AVANT la comparaison, en une seule
-- opération. Des requêtes parallèles ne peuvent plus lire toutes « 0 essai ».
create or replace function public.consommer_essai_code(p_id uuid)
returns table (code_hash text, essais int)
language sql
set search_path = public
as $$
  update public.revendications r
     set essais = r.essais + 1
   where r.id = p_id
     and r.statut = 'code_envoye'
     and r.essais < 5
     and r.code_expire > now()
  returning r.code_hash, r.essais;
$$;
revoke all on function public.consommer_essai_code(uuid) from public, anon, authenticated;
grant execute on function public.consommer_essai_code(uuid) to service_role;

-- Compteurs d'envoi par jour (adresse IP, e-mail, compte) : incrément atomique,
-- qui compte aussi les tentatives refusées.
create table if not exists public.limites_envoi (
  cle text not null,
  jour date not null default current_date,
  n int not null default 0,
  primary key (cle, jour)
);
alter table public.limites_envoi enable row level security;
revoke all on public.limites_envoi from public, anon, authenticated;
grant select, insert, update, delete on public.limites_envoi to service_role;

create or replace function public.compter_envoi(p_cle text)
returns int
language sql
set search_path = public
as $$
  insert into public.limites_envoi (cle, jour, n) values (p_cle, current_date, 1)
  on conflict (cle, jour) do update set n = public.limites_envoi.n + 1
  returning n;
$$;
revoke all on function public.compter_envoi(text) from public, anon, authenticated;
grant execute on function public.compter_envoi(text) to service_role;
