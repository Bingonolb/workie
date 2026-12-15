-- Appliquée en base le 2026-12-15.
-- Les compteurs ne servent que le jour même : les jours passés sont purgés au
-- fil des appels. Les clés e-mail sont désormais des empreintes (code).
create or replace function public.compter_envoi(p_cle text)
returns int
language sql
set search_path = public
as $$
  delete from public.limites_envoi where jour < current_date - 1;
  insert into public.limites_envoi (cle, jour, n) values (p_cle, current_date, 1)
  on conflict (cle, jour) do update set n = public.limites_envoi.n + 1
  returning n;
$$;
revoke all on function public.compter_envoi(text) from public, anon, authenticated;
grant execute on function public.compter_envoi(text) to service_role;
delete from public.limites_envoi where cle like 'email:%@%';
