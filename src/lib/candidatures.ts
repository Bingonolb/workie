import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { candidaturesOuvertes } from "@/lib/ouverture";

export { ETAPES, type Etape } from "@/lib/etapesCandidature";

/**
 * Vrai si la fiche reçoit les candidatures sur Workie (entreprise pilote
 * Pro Max) et que la fonction est ouverte sur ce site.
 */
export const entrepriseRecoit = cache(async (companyId: string | null | undefined): Promise<boolean> => {
  if (!candidaturesOuvertes || !companyId) return false;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (createAdminClient().from("candidatures_ouvertes" as any) as any).select("company_id").eq("company_id", companyId).maybeSingle();
  return !!data;
});

/**
 * Vrai si l'onglet Candidatures doit s'afficher : la fiche reçoit, ou elle
 * garde des candidatures reçues avant la fin du pilote. Fermer la réception
 * n'enlève jamais à l'entreprise les dossiers qu'elle traite encore.
 */
export const boiteVisible = cache(async (companyId: string | null | undefined): Promise<boolean> => {
  if (!candidaturesOuvertes || !companyId) return false;
  if (await entrepriseRecoit(companyId)) return true;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { count } = await (createAdminClient().from("candidatures" as any) as any).select("id", { count: "exact", head: true }).eq("company_id", companyId);
  return (count ?? 0) > 0;
});

/** Le nombre de candidatures pas encore ouvertes, pour la pastille de l'onglet. */
export const nouvellesCandidatures = cache(async (companyId: string | null | undefined): Promise<number> => {
  if (!candidaturesOuvertes || !companyId) return 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { count } = await (createAdminClient().from("candidatures" as any) as any).select("id", { count: "exact", head: true }).eq("company_id", companyId).eq("etape", "recue");
  return count ?? 0;
});
