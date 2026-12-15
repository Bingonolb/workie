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
