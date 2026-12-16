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

/** Vrai si l'entreprise exige une lettre de motivation (son choix, dans sa boîte). */
export const lettreRequise = cache(async (companyId: string | null | undefined): Promise<boolean> => {
  if (!candidaturesOuvertes || !companyId) return false;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (createAdminClient().from("candidatures_ouvertes" as any) as any).select("lettre_requise").eq("company_id", companyId).maybeSingle();
  return !!(data as { lettre_requise?: boolean } | null)?.lettre_requise;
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
  const depuis = await accesDepuis(companyId);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { count } = await (createAdminClient().from("candidatures" as any) as any).select("id", { count: "exact", head: true }).eq("company_id", companyId).eq("etape", "recue").gte("cree_le", depuis ?? "1970-01-01");
  return count ?? 0;
});

/**
 * Depuis quand l'équipe actuelle gère la fiche. Les dossiers plus anciens
 * étaient adressés à une équipe précédente (abonnement terminé, fiche reprise
 * par quelqu'un d'autre) : la nouvelle ne les voit pas.
 */
export async function accesDepuis(companyId: string): Promise<string | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (createAdminClient().from("revendications" as any) as any).select("activee_le").eq("company_id", companyId).eq("statut", "active").not("activee_le", "is", null).order("activee_le", { ascending: true }).limit(1).maybeSingle();
  return (data?.activee_le as string | undefined) ?? null;
}

/**
 * Efface tous les CV et lettres d'un compte (rangés sous son identifiant),
 * avant la suppression du compte : sans quoi les fichiers resteraient jusqu'au
 * nettoyage de nuit, après les lignes qui les désignaient.
 */
export async function effacerDocumentsDe(userId: string): Promise<void> {
  const stockage = createAdminClient().storage.from("cv");
  for (let tour = 0; tour < 20; tour++) {
    const { data } = await stockage.list(userId, { limit: 1000 });
    if (!data?.length) return;
    const { error } = await stockage.remove(data.map(f => `${userId}/${f.name}`));
    if (error) { console.error("[cv] effacement du compte incomplet :", error.message); return; }
  }
}
