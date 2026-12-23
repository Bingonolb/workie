import type Stripe from "stripe";
import type { Niveau } from "@/lib/tarifs";

/** Le niveau d'un de nos produits ; null pour un produit créé par Stripe. */
export function niveauDuProduit(id: string | null | undefined): Niveau | null {
  if (id?.startsWith("workie_pro_max_")) return "pro_max";
  return id?.startsWith("workie_pro_") ? "pro" : null;
}

/**
 * Le produit Stripe d'une fiche pour une formule, créé au premier besoin.
 *
 * Le produit né de la page de paiement ne peut pas servir à changer de
 * formule : Stripe l'archive, refuse tout nouveau prix dessus et interdit de
 * le réactiver ou de le renommer (« created by Stripe automatically »). Sans
 * produit à nous, aucun passage de Pro à Pro Max, ni retour, n'aboutissait.
 * Constaté en mode test le 2026-12-23.
 *
 * L'identifiant est fixe : deux appels au même instant tombent sur le même
 * produit, et la facture porte toujours le nom de la bonne formule.
 */
export async function produitDeFiche(
  stripe: Pick<Stripe, "products">, companyId: string, niveau: Niveau, texte: { name: string; description: string },
): Promise<string> {
  const id = `workie_${niveau}_${companyId}`;
  const existe = async () => {
    const p = await stripe.products.retrieve(id).catch((e: { code?: string }) => {
      if (e?.code === "resource_missing") return null;
      throw e;
    });
    if (!p) return false;
    const { active, name } = p as Stripe.Product;
    if (!active || name !== texte.name) await stripe.products.update(id, { active: true, ...texte });
    return true;
  };
  if (await existe()) return id;
  try {
    await stripe.products.create({ id, ...texte, metadata: { company_id: companyId, niveau } });
  } catch (e) {
    // Créé entre-temps par un autre onglet : il convient. Sinon, vraie erreur.
    if ((e as { code?: string })?.code !== "resource_already_exists") throw e;
  }
  return id;
}
