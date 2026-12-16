"use server";

import Stripe from "stripe";
import { ficheGeree } from "@/lib/actions/espaceEntreprise";
import { createAdminClient } from "@/lib/supabase/admin";
import { candidaturesOuvertes } from "@/lib/ouverture";
import { tarif, montantFacture, type Formule, type Niveau } from "@/lib/tarifs";
import { estProMax, ouvrirProMax, fermerProMax } from "@/lib/proMax";
import { revaliderPage } from "@/lib/revaliderPage";
import { tRequete } from "@/i18n/requete";

/*
 * Passer de Pro à Pro Max (et revenir), depuis l'espace entreprise.
 *
 * Le même abonnement Stripe change de prix : pas de second abonnement, pas de
 * seconde carte à saisir. Vers Pro Max, la différence de la période en cours
 * est facturée tout de suite, au prorata, et la réception s'ouvre dès que le
 * paiement passe. Vers Pro, le trop-payé est crédité sur la prochaine facture
 * et la réception se ferme ; les dossiers reçus restent jusqu'à leur effacement.
 */

type Etat = {
  niveau: Niveau; formule: Formule; pilote: boolean;
  /** Montant facturé aujourd'hui pour passer à Pro Max (CHF), si Stripe sait le dire. */
  aPayer: number | null;
};

async function contexte() {
  const fiche = await ficheGeree();
  if (!fiche || fiche.vueAdmin || !process.env.STRIPE_SECRET_KEY) return null;
  const { data } = await createAdminClient().from("companies").select("stripe_subscription_id, stripe_customer_id").eq("id", fiche.id).maybeSingle();
  const subId = (data as { stripe_subscription_id?: string | null } | null)?.stripe_subscription_id;
  if (!subId) return null;
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sub = await stripe.subscriptions.retrieve(subId) as any;
  const item = sub.items?.data?.[0];
  if (!item || !["active", "trialing"].includes(sub.status)) return null;
  const formule: Formule = item.price?.recurring?.interval === "year" ? "annuel" : "mensuel";
  return { fiche, stripe, sub, item, formule };
}

async function estPilote(companyId: string): Promise<boolean> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (createAdminClient().from("candidatures_ouvertes" as any) as any).select("origine").eq("company_id", companyId).maybeSingle();
  return data?.origine === "pilote";
}

/** Où en est l'abonnement, et ce que coûterait le passage à Pro Max aujourd'hui. */
export async function etatNiveau(): Promise<Etat | null> {
  if (!candidaturesOuvertes) return null;
  try {
    const c = await contexte();
    if (!c) return null;
    const niveau: Niveau = estProMax(c.sub) ? "pro_max" : "pro";
    let aPayer: number | null = null;
    if (niveau === "pro") {
      const apercu = await c.stripe.invoices.createPreview({
        customer: typeof c.sub.customer === "string" ? c.sub.customer : c.sub.customer.id,
        subscription: c.sub.id,
        subscription_details: {
          proration_behavior: "always_invoice",
          items: [{ id: c.item.id, price_data: { currency: "chf", product: typeof c.item.price.product === "string" ? c.item.price.product : c.item.price.product.id, unit_amount: montantFacture(tarif("pro_max", c.formule).chf), recurring: { interval: c.formule === "annuel" ? "year" : "month" } } }],
        },
      }).catch(() => null);
      if (apercu) aPayer = Math.max(0, apercu.amount_due) / 100;
    }
    return { niveau, formule: c.formule, pilote: await estPilote(c.fiche.id), aPayer };
  } catch {
    return null;
  }
}

/** Change le niveau de l'abonnement en titre. */
export async function changerNiveau(niveau: Niveau): Promise<{ error?: string; ok?: true }> {
  const t = await tRequete();
  if (!candidaturesOuvertes || (niveau !== "pro" && niveau !== "pro_max")) return { error: t("niveau.eIndispo") };
  try {
    const c = await contexte();
    if (!c) return { error: t("niveau.eIndispo") };
    const actuel: Niveau = estProMax(c.sub) ? "pro_max" : "pro";
    if (actuel === niveau) return { ok: true };
    const produit = typeof c.item.price.product === "string" ? c.item.price.product : c.item.price.product.id;
    const vers = tarif(niveau, c.formule);
    await c.stripe.subscriptions.update(c.sub.id, {
      items: [{ id: c.item.id, price_data: { currency: "chf", product: produit, unit_amount: montantFacture(vers.chf), recurring: { interval: vers.intervalle } } }],
      // Vers Pro Max : la différence est encaissée maintenant ; si la carte
      // refuse, rien ne change. Vers Pro : crédit sur la prochaine facture.
      proration_behavior: niveau === "pro_max" ? "always_invoice" : "create_prorations",
      payment_behavior: niveau === "pro_max" ? "error_if_incomplete" : "allow_incomplete",
      metadata: { ...c.sub.metadata, niveau },
    }, { idempotencyKey: `niveau-${c.sub.id}-${niveau}-${c.item.id}-${Math.floor(Date.now() / 60000)}` });
    // Le nom sur les factures suit le niveau.
    await c.stripe.products.update(produit, { name: t(niveau === "pro_max" ? "stripe.maxNom" : "stripe.aboNom", { nom: c.fiche.name }), description: t(niveau === "pro_max" ? "stripe.maxDescription" : "stripe.aboDescription") }).catch(() => {});
    if (niveau === "pro_max") await ouvrirProMax(c.fiche.id, c.sub.id);
    else await fermerProMax(c.fiche.id);
    revaliderPage("/espace-entreprise", "layout");
    revaliderPage("/entreprise/[slug]", "page");
    return { ok: true };
  } catch (e) {
    // Carte refusée, authentification bancaire demandée : rien n'a changé.
    const code = (e as { code?: string })?.code;
    return { error: t(code === "card_declined" || code === "subscription_payment_intent_requires_action" ? "niveau.ePaiement" : "niveau.eGenerique") };
  }
}
