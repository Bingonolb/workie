"use server";

import Stripe from "stripe";
import { ficheGeree } from "@/lib/actions/espaceEntreprise";
import { createAdminClient } from "@/lib/supabase/admin";
import { tarif, montantFacture, prixEnTest, type Formule, type Niveau } from "@/lib/tarifs";
import { estProMax, ouvrirProMax, fermerProMax, abonnementVivant } from "@/lib/proMax";
import { proMaxEnVente, creeEnTest } from "@/lib/venteProMax";
import { revaliderPage } from "@/lib/revaliderPage";
import { tRequete } from "@/i18n/requete";

/*
 * Passer de Pro à Pro Max (et revenir), depuis l'espace entreprise.
 *
 * Le même abonnement Stripe change de prix : pas de second abonnement, pas de
 * seconde carte à saisir. Dans les deux sens, la différence de la période en
 * cours est réglée tout de suite, au prorata : encaissée vers Pro Max (la
 * réception s'ouvre dès que le paiement passe), créditée vers Pro (la
 * réception se ferme ; les dossiers reçus restent jusqu'à leur effacement).
 *
 * Refusé quand l'abonnement est résilié pour la fin de période (on paierait un
 * service qui s'arrête, ou on perdrait un crédit), en impayé, ou créé dans
 * l'autre monde de prix (test ou réel).
 */

type Etat = {
  niveau: Niveau; formule: Formule; pilote: boolean;
  /** Montant facturé aujourd'hui pour passer à Pro Max (CHF), si Stripe sait le dire. */
  aPayer: number | null;
  /** Instant du calcul : le prorata encaissé sera celui qui a été montré. */
  prorata: number;
  /** Abonnement résilié pour la fin de période : date de fin (ISO). */
  finLe: string | null;
  /** Aucune offre en ligne : personne ne pourrait postuler. */
  sansOffre: boolean;
  /** Le changement est-il possible ici (statut, monde de prix) ? */
  modifiable: boolean;
};

async function contexte() {
  const fiche = await ficheGeree();
  if (!fiche || fiche.vueAdmin || !process.env.STRIPE_SECRET_KEY) return null;
  const { data } = await createAdminClient().from("companies").select("stripe_subscription_id").eq("id", fiche.id).maybeSingle();
  const subId = (data as { stripe_subscription_id?: string | null } | null)?.stripe_subscription_id;
  if (!subId) return null;
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sub = await stripe.subscriptions.retrieve(subId) as any;
  const item = sub.items?.data?.[0];
  if (!item || !abonnementVivant(sub)) return null;
  const formule: Formule = item.price?.recurring?.interval === "year" ? "annuel" : "mensuel";
  const fin: number = sub.current_period_end ?? item.current_period_end ?? 0;
  const finLe = sub.cancel_at_period_end && fin ? new Date(fin * 1000).toISOString() : null;
  const modifiable = sub.status !== "past_due" && !finLe && creeEnTest(sub) === prixEnTest();
  return { fiche, stripe, sub, item, formule, finLe, modifiable };
}

async function estPilote(companyId: string): Promise<boolean> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (createAdminClient().from("candidatures_ouvertes" as any) as any).select("origine").eq("company_id", companyId).maybeSingle();
  return data?.origine === "pilote";
}

async function aDesOffres(companyId: string): Promise<boolean> {
  const { data } = await createAdminClient().from("job_offers").select("id, expires_at").eq("company_id", companyId).eq("is_active", true).limit(50);
  const maintenant = Date.now();
  return (data ?? []).some(o => !o.expires_at || new Date(o.expires_at as string).getTime() > maintenant);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function prixPour(c: { item: any; formule: Formule }, niveau: Niveau) {
  const produit = typeof c.item.price.product === "string" ? c.item.price.product : c.item.price.product.id;
  const vers = tarif(niveau, c.formule);
  return { produit, price_data: { currency: "chf", product: produit, unit_amount: montantFacture(vers.chf), recurring: { interval: vers.intervalle } } };
}

/** Où en est l'abonnement, et ce que coûterait le passage à Pro Max aujourd'hui. */
export async function etatNiveau(): Promise<Etat | null> {
  if (!proMaxEnVente()) return null;
  try {
    const c = await contexte();
    if (!c) return null;
    const niveau: Niveau = estProMax(c.sub) ? "pro_max" : "pro";
    const prorata = Math.floor(Date.now() / 1000);
    let aPayer: number | null = null;
    if (niveau === "pro" && c.modifiable) {
      const apercu = await c.stripe.invoices.createPreview({
        customer: typeof c.sub.customer === "string" ? c.sub.customer : c.sub.customer.id,
        subscription: c.sub.id,
        subscription_details: {
          proration_behavior: "always_invoice",
          proration_date: prorata,
          items: [{ id: c.item.id, price_data: prixPour(c, "pro_max").price_data }],
        },
      }).catch(() => null);
      if (apercu) aPayer = Math.max(0, apercu.amount_due) / 100;
    }
    const [pilote, offres] = await Promise.all([estPilote(c.fiche.id), aDesOffres(c.fiche.id)]);
    return { niveau, formule: c.formule, pilote, aPayer, prorata, finLe: c.finLe, sansOffre: !offres, modifiable: c.modifiable };
  } catch {
    return null;
  }
}

/** Change le niveau de l'abonnement en titre. `prorata` : l'instant du montant montré. */
export async function changerNiveau(niveau: Niveau, prorata?: number): Promise<{ error?: string; ok?: true }> {
  const t = await tRequete();
  if (!proMaxEnVente() || (niveau !== "pro" && niveau !== "pro_max")) return { error: t("niveau.eIndispo") };
  try {
    const c = await contexte();
    if (!c) return { error: t("niveau.eIndispo") };
    if (c.finLe) return { error: t("niveau.resilie", { date: new Date(c.finLe).toLocaleDateString("fr-CH") }) };
    if (!c.modifiable) return { error: t("niveau.eIndispo") };
    const actuel: Niveau = estProMax(c.sub) ? "pro_max" : "pro";
    if (actuel === niveau) return { ok: true };
    if (niveau === "pro_max" && !(await aDesOffres(c.fiche.id))) return { error: t("niveau.sansOffre") };
    // Le montant montré reste valable dix minutes ; au-delà, Stripe recalcule.
    const maintenant = Math.floor(Date.now() / 1000);
    const date = prorata && prorata <= maintenant && maintenant - prorata < 600 ? prorata : maintenant;
    const { produit, price_data } = prixPour(c, niveau);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const maj = await c.stripe.subscriptions.update(c.sub.id, {
      items: [{ id: c.item.id, price_data }],
      // Dans les deux sens, la différence se règle maintenant : encaissée vers
      // Pro Max (si la carte refuse, rien ne change), créditée vers Pro.
      proration_behavior: "always_invoice",
      proration_date: date,
      payment_behavior: niveau === "pro_max" ? "error_if_incomplete" : "allow_incomplete",
      metadata: { ...c.sub.metadata, niveau },
    }, {
      // Le prix actuel change à chaque passage : une clé par vraie transition,
      // jamais la réponse d'un aller-retour précédent.
      idempotencyKey: `niveau-${c.sub.id}-${c.item.price.id}-${niveau}-${date}`,
    }) as any;
    // L'état suit ce que Stripe a réellement enregistré.
    const devenu = estProMax(maj);
    await c.stripe.products.update(produit, { name: t(devenu ? "stripe.maxNom" : "stripe.aboNom", { nom: c.fiche.name }), description: t(devenu ? "stripe.maxDescription" : "stripe.aboDescription") }).catch(() => {});
    if (devenu) await ouvrirProMax(c.fiche.id, maj.id);
    else await fermerProMax(c.fiche.id);
    revaliderPage("/espace-entreprise", "layout");
    return devenu === (niveau === "pro_max") ? { ok: true } : { error: t("niveau.eGenerique") };
  } catch (e) {
    // Carte refusée, authentification bancaire demandée : rien n'a changé.
    const err = e as { type?: string; code?: string };
    const paiement = err?.type === "StripeCardError" || err?.code === "card_declined" || err?.code === "subscription_payment_intent_requires_action";
    return { error: t(paiement ? "niveau.ePaiement" : "niveau.eGenerique") };
  }
}
