-- Une demande déposée est toujours « en attente » : personne ne peut la
-- déposer déjà acceptée.
alter policy claims_insert on public.company_claims
  with check ((select auth.uid()) is not null and user_id = (select auth.uid())
    and status = 'pending' and reviewed_by is null and reviewed_at is null);
