-- robots.txt de chaque site lu par WorkieSync, gardé 24 h (RFC 9309, 2.4).
-- C'est aussi la preuve de ce que le site autorisait, et quand.
create table if not exists public.robots_consignes (
  origine text primary key,
  statut integer not null,
  texte text not null default '',
  lu_le timestamptz not null default now()
);
alter table public.robots_consignes enable row level security;
revoke all on public.robots_consignes from anon, authenticated;
