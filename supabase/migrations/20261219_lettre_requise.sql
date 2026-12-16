-- La lettre de motivation : l'entreprise décide si elle est obligatoire.
alter table public.candidatures_ouvertes add column if not exists lettre_requise boolean not null default false;
