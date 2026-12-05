-- length() décompressait le texte de chaque offre à chaque appel de la vue
-- (845 ms sur 20 000 offres, cache froid) ; octet_length lit la taille sans
-- décompresser (10 ms). Appliquée en base le 2026-12-05.
create or replace view public.offres_explorer as
 SELECT id, company_id, title, description, location, contract_type, salary_range, is_active, created_at, expires_at,
    apply_url, requirements, experience_level, work_mode, apply_click_count, view_count, missions, avantages,
    taux_min, taux_max, entree, langues, source, source_ref, synced_at, langue, titre_norm,
    row_number() OVER (PARTITION BY company_id, langue ORDER BY created_at DESC, id) AS rang_entreprise,
    (('x'::text || substr(md5(id::text), 1, 8)))::bit(32)::integer AS melange,
    CASE langue WHEN 'fr' THEN 1 WHEN 'de' THEN 2 WHEN 'en' THEN 3 WHEN 'it' THEN 4 ELSE 5 END AS rang_langue_fr,
    CASE langue WHEN 'de' THEN 1 WHEN 'fr' THEN 2 WHEN 'en' THEN 3 WHEN 'it' THEN 4 ELSE 5 END AS rang_langue_de
   FROM job_offers o
  WHERE is_active AND (expires_at IS NULL OR expires_at > now())
    AND NOT (EXISTS (SELECT 1 FROM companies c WHERE c.id = o.company_id AND c.masquee))
    AND (source IS NULL OR octet_length(COALESCE(description, ''::text)) >= 40);
