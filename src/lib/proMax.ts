import { createAdminClient } from "@/lib/supabase/admin";
import { niveauDuProduit } from "@/lib/produitStripe";
import { gestionnairesDe } from "@/lib/gestionnaires";
import { sendProMaxActif, sendProMaxFin, sendAlerteAdmin } from "@/lib/email";
import { revalidateTag } from "next/cache";
import { revaliderPage } from "@/lib/revaliderPage";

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

/**
 * L'abonnement Stripe est-il un Pro Max ? Ce qui est facturé fait foi : après
 * un changement de formule, le produit est à nous et son identifiant dit le
 * niveau. Un abonnement tout juste né du paiement porte un produit créé par
 * Stripe : ses métadonnées répondent alors.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const estProMax = (sub: any): boolean => {
  const p = sub?.items?.data?.[0]?.price?.product;
  const niveau = niveauDuProduit(typeof p === "string" ? p : p?.id);
  return (niveau ?? sub?.metadata?.niveau) === "pro_max";
};

/** Un abonnement qui donne accès : actif, à l'essai, ou impayé en cours de relance. Règle unique du site. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const abonnementVivant = (sub: any): boolean => sub?.status === "active" || sub?.status === "trialing" || sub?.status === "past_due";

/** Le bouton « Postuler sur Workie » apparaît ou disparaît : les caches des offres suivent. */
function rafraichirOffres() {
  try {
    revalidateTag("companies", {});
    revaliderPage("/entreprise/[slug]", "page");
    revaliderPage("/emploi/offre/[cle]", "page");
  } catch { /* hors requête (script) : rien à revalider */ }
}

async function nomFiche(companyId: string): Promise<string> {
  const { data } = await createAdminClient().from("companies").select("name").eq("id", companyId).maybeSingle();
  return (data?.name as string | undefined) ?? "Workie";
}

/**
 * Ouvre Pro Max pour la fiche. Rend vrai si la réception vient de s'ouvrir.
 * L'état en base suit toujours Stripe, quel que soit l'environnement : ce qui
 * est montré au public reste filtré par `entrepriseRecoit`.
 * `sansEmail` : à l'activation, l'e-mail de bienvenue annonce déjà Pro Max.
 */
export async function ouvrirProMax(companyId: string, subId: string, { sansEmail = false } = {}): Promise<boolean> {
  const { data: ligne } = await table().select("origine, stripe_subscription_id").eq("company_id", companyId).maybeSingle();
  if (ligne) {
    // Un pilote qui se met à payer devient un abonnement : sinon fermer le
    // pilote couperait un client, et résilier laisserait Pro Max gratuit.
    if (ligne.origine !== "abonnement" || ligne.stripe_subscription_id !== subId) {
      const { error } = await table().update({ origine: "abonnement", stripe_subscription_id: subId }).eq("company_id", companyId);
      if (error) console.error("[pro-max] conversion impossible:", error.message);
    }
    return false;
  }
  const { error } = await table().insert({ company_id: companyId, origine: "abonnement", stripe_subscription_id: subId });
  // 23505 : l'autre chemin vient de l'ouvrir. Lui seul prévient.
  if (error) {
    if (error.code !== "23505") console.error("[pro-max] ouverture impossible:", error.message);
    return false;
  }
  rafraichirOffres();
  const [gens, nom] = await Promise.all([gestionnairesDe(companyId), nomFiche(companyId)]);
  if (!sansEmail) await Promise.all(gens.map(g => sendProMaxActif(g.email, g.prenom, nom, g.langue)));
  await sendAlerteAdmin(`nouvel abonnement Pro Max : ${nom}`, [
    `${nom} reçoit désormais les candidatures sur Workie.`,
    "Rien à faire : la réception s'est ouverte avec le paiement.",
  ], { libelle: "Ouvrir Pro Max", chemin: "/admin/pro-max" });
  return true;
}

/**
 * Ferme Pro Max payé pour la fiche (jamais un pilote). Rend vrai si elle vient de se fermer.
 * `sansEmail` : l'abonnement entier s'arrête, l'e-mail de fin d'abonnement suffit.
 */
export async function fermerProMax(companyId: string, { sansEmail = false } = {}): Promise<boolean> {
  const { data } = await table().delete().eq("company_id", companyId).eq("origine", "abonnement").select("company_id");
  if (!data?.length) return false;
  rafraichirOffres();
  if (sansEmail) return true;
  const [gens, nom] = await Promise.all([gestionnairesDe(companyId), nomFiche(companyId)]);
  await Promise.all(gens.map(g => sendProMaxFin(g.email, g.prenom, nom, g.langue)));
  return true;
}

/** Aligne la réception sur l'abonnement : actif et Pro Max, elle s'ouvre ; sinon elle se ferme. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function alignerProMax(companyId: string, sub: any): Promise<void> {
  if (abonnementVivant(sub) && estProMax(sub)) await ouvrirProMax(companyId, sub.id);
  else await fermerProMax(companyId);
}
