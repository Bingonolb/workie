import { createAdminClient } from "@/lib/supabase/admin";
import { gestionnairesDe } from "@/lib/gestionnaires";
import { sendProMaxActif, sendProMaxFin, sendAlerteAdmin } from "@/lib/email";
import { candidaturesOuvertes } from "@/lib/ouverture";

/*
 * Pro Max payé : l'abonnement Stripe ouvre et ferme la réception des
 * candidatures. Les pilotes ouverts à la main par l'administration ne sont
 * jamais touchés ici : un abonnement qui s'arrête ne ferme pas un pilote.
 *
 * Appelé par trois chemins qui peuvent se croiser (retour de paiement,
 * passage depuis l'espace, webhook) : chaque fonction est idempotente, et
 * seul le vrai changement d'état envoie un e-mail.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const table = () => createAdminClient().from("candidatures_ouvertes" as any) as any;

/** L'abonnement Stripe est-il un Pro Max ? Le niveau est écrit dans ses métadonnées. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const estProMax = (sub: any): boolean => sub?.metadata?.niveau === "pro_max";

async function nomFiche(companyId: string): Promise<string> {
  const { data } = await createAdminClient().from("companies").select("name").eq("id", companyId).maybeSingle();
  return (data?.name as string | undefined) ?? "Workie";
}

/** Ouvre Pro Max pour la fiche. Rend vrai si la réception vient de s'ouvrir. */
export async function ouvrirProMax(companyId: string, subId: string): Promise<boolean> {
  if (!candidaturesOuvertes) return false;
  const { data: ligne } = await table().select("origine, stripe_subscription_id").eq("company_id", companyId).maybeSingle();
  if (ligne) {
    // Déjà ouverte : un pilote le reste ; un abonnement suit son identifiant.
    if (ligne.origine === "abonnement" && ligne.stripe_subscription_id !== subId) {
      await table().update({ stripe_subscription_id: subId }).eq("company_id", companyId).eq("origine", "abonnement");
    }
    return false;
  }
  const { error } = await table().insert({ company_id: companyId, origine: "abonnement", stripe_subscription_id: subId });
  // 23505 : l'autre chemin vient de l'ouvrir. Lui seul prévient.
  if (error) return false;
  const [gens, nom] = await Promise.all([gestionnairesDe(companyId), nomFiche(companyId)]);
  await Promise.all(gens.map(g => sendProMaxActif(g.email, g.prenom, nom, g.langue)));
  await sendAlerteAdmin(`nouvel abonnement Pro Max : ${nom}`, [
    `${nom} reçoit désormais les candidatures sur Workie.`,
    "Rien à faire : la réception s'est ouverte avec le paiement.",
  ], { libelle: "Ouvrir Pro Max", chemin: "/admin/pro-max" });
  return true;
}

/** Ferme Pro Max payé pour la fiche (jamais un pilote). Rend vrai si elle vient de se fermer. */
export async function fermerProMax(companyId: string): Promise<boolean> {
  const { data } = await table().delete().eq("company_id", companyId).eq("origine", "abonnement").select("company_id");
  if (!data?.length) return false;
  const [gens, nom] = await Promise.all([gestionnairesDe(companyId), nomFiche(companyId)]);
  await Promise.all(gens.map(g => sendProMaxFin(g.email, g.prenom, nom, g.langue)));
  return true;
}

/** Aligne la réception sur l'abonnement : actif et Pro Max, elle s'ouvre ; sinon elle se ferme. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function alignerProMax(companyId: string, sub: any): Promise<void> {
  // Même règle que l'abonnement : un impayé en cours de relance garde l'accès.
  const actif = sub?.status === "active" || sub?.status === "trialing" || sub?.status === "past_due";
  if (actif && estProMax(sub)) await ouvrirProMax(companyId, sub.id);
  else await fermerProMax(companyId);
}
