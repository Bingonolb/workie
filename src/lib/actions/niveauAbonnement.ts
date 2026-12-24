"use server";

import Stripe from "stripe";
import { ficheGeree } from "@/lib/actions/espaceEntreprise";
import { synchroniserAbonnement } from "@/lib/synchroAbonnement";
import { createAdminClient } from "@/lib/supabase/admin";
import { tarif, montantFacture, prixEnTest, type Formule, type Niveau } from "@/lib/tarifs";
import { estProMax, ouvrirProMax, fermerProMax, abonnementVivant } from "@/lib/proMax";
import { proMaxEnVente, creeEnTest } from "@/lib/venteProMax";
import { candidaturesOuvertes } from "@/lib/ouverture";
import { produitDeFiche } from "@/lib/produitStripe";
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
 * Le passage du mois à l'année (et retour) suit la même règle : le déjà payé
 * est déduit, le trop-payé règle les factures suivantes.
 *
 * Refusé quand l'abonnement est résilié pour la fin de période (on paierait un
 * service qui s'arrête, ou on perdrait un crédit), en impayé, ou créé dans
 * l'autre monde de prix (test ou réel).
 */

type Etat = {
  niveau: Niveau; formule: Formule; pilote: boolean;
  /** Pro Max se vend-il ici ? Sinon, seul le rythme de paiement se change. */
  enVente: boolean;
  /** Montant facturé aujourd'hui pour passer à l'année (CHF), si Stripe sait le dire. */
  aPayerAnnuel: number | null;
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
  if (!candidaturesOuvertes) return false;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (createAdminClient().from("candidatures_ouvertes" as any) as any).select("origine").eq("company_id", companyId).maybeSingle();
  return data?.origine === "pilote";
}

async function aDesOffres(companyId: string): Promise<boolean> {
  const { data } = await createAdminClient().from("job_offers").select("id, expires_at").eq("company_id", companyId).eq("is_active", true).limit(50);
  const maintenant = Date.now();
  return (data ?? []).some(o => !o.expires_at || new Date(o.expires_at as string).getTime() > maintenant);
}

type Contexte = NonNullable<Awaited<ReturnType<typeof contexte>>>;

/** Le prix d'un niveau pour cette fiche, sur un produit Stripe à nous. */
async function prixPour(c: Contexte, niveau: Niveau, formule: Formule) {
  const t = await tRequete();
  const max = niveau === "pro_max";
  const product = await produitDeFiche(c.stripe, c.fiche.id, niveau, {
    name: t(max ? "stripe.maxNom" : "stripe.aboNom", { nom: c.fiche.name }),
    description: t(max ? "stripe.maxDescription" : "stripe.aboDescription"),
  });
  const vers = tarif(niveau, formule);
  return { currency: "chf", product, unit_amount: montantFacture(vers.chf), recurring: { interval: vers.intervalle } };
}

/** Ce que Stripe encaisserait aujourd'hui pour ce changement (CHF), ou null s'il ne sait pas le dire. */
async function montantDuJour(c: Contexte, niveau: Niveau, formule: Formule, prorata: number): Promise<number | null> {
  try {
    const price_data = await prixPour(c, niveau, formule);
    const apercu = await c.stripe.invoices.createPreview({
      customer: typeof c.sub.customer === "string" ? c.sub.customer : c.sub.customer.id,
      subscription: c.sub.id,
      subscription_details: { proration_behavior: "always_invoice", proration_date: prorata, items: [{ id: c.item.id, price_data }] },
    });
    return Math.max(0, apercu.amount_due) / 100;
  } catch (e) {
    console.error("[niveau] aperçu refusé par Stripe :", (e as Error)?.message);
    return null;
  }
}

/** Où en est l'abonnement, et ce que coûterait chaque changement aujourd'hui. */
export async function etatNiveau(): Promise<Etat | null> {
  const enVente = proMaxEnVente();
  try {
    const c = await contexte();
    if (!c || (!enVente && !c.modifiable)) return null;
    const niveau: Niveau = estProMax(c.sub) ? "pro_max" : "pro";
    const prorata = Math.floor(Date.now() / 1000);
    const [aPayer, aPayerAnnuel, pilote, offres] = await Promise.all([
      enVente && niveau === "pro" && c.modifiable ? montantDuJour(c, "pro_max", c.formule, prorata) : null,
      c.formule === "mensuel" && c.modifiable ? montantDuJour(c, niveau, "annuel", prorata) : null,
      estPilote(c.fiche.id), aDesOffres(c.fiche.id),
    ]);
    return { niveau, formule: c.formule, pilote, enVente, aPayer, aPayerAnnuel, prorata, finLe: c.finLe, sansOffre: !offres, modifiable: c.modifiable };
  } catch {
    return null;
  }
}

/**
 * Le paiement d'un changement n'est pas passé : Stripe le garde en attente.
 * Si la banque demande une confirmation (3-D Secure), on rend la page où la
 * donner ; le changement s'applique dès qu'elle est donnée. Sinon la facture
 * est annulée, et rien n'a changé.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function paiementEnAttente(c: Contexte, facture: any): Promise<string | null> {
  if (!facture?.id) return null;
  const { data } = await c.stripe.invoicePayments.list({ invoice: facture.id, limit: 1 });
  const pi = data[0]?.payment?.payment_intent;
  if (pi) {
    const intention = typeof pi === "string" ? await c.stripe.paymentIntents.retrieve(pi) : pi;
    if (intention.status === "requires_action" && facture.hosted_invoice_url) return facture.hosted_invoice_url;
  }
  await c.stripe.invoices.voidInvoice(facture.id);
  return null;
}

type Changement = { error?: string; ok?: true; confirmation?: string };

/** Change le niveau ou le rythme de l'abonnement en titre. `prorata` : l'instant du montant montré. */
export async function changerAbonnement(vers: { niveau?: Niveau; formule?: Formule }, prorata?: number): Promise<Changement> {
  const t = await tRequete();
  const indispo = { error: t("niveau.eIndispo") };
  if (vers?.niveau && vers.niveau !== "pro" && vers.niveau !== "pro_max") return indispo;
  if (vers?.formule && vers.formule !== "mensuel" && vers.formule !== "annuel") return indispo;
  try {
    const c = await contexte();
    if (!c) return indispo;
    if (c.finLe) return { error: t("niveau.resilie", { date: new Date(c.finLe).toLocaleDateString("fr-CH") }) };
    if (!c.modifiable) return indispo;
    const actuel: Niveau = estProMax(c.sub) ? "pro_max" : "pro";
    const niveau = vers.niveau ?? actuel, formule = vers.formule ?? c.formule;
    if (actuel === niveau && c.formule === formule) return { ok: true };
    if (actuel !== niveau && niveau === "pro_max") {
      if (!proMaxEnVente()) return indispo;
      if (!(await aDesOffres(c.fiche.id))) return { error: t("niveau.sansOffre") };
    }
    // Le montant montré reste valable dix minutes ; au-delà, Stripe recalcule.
    const maintenant = Math.floor(Date.now() / 1000);
    const date = prorata && prorata <= maintenant && maintenant - prorata < 600 ? prorata : maintenant;
    const price_data = await prixPour(c, niveau, formule);
    const derniere = typeof c.sub.latest_invoice === "string" ? c.sub.latest_invoice : c.sub.latest_invoice?.id;
    const maj = await c.stripe.subscriptions.update(c.sub.id, {
      items: [{ id: c.item.id, price_data }],
      proration_behavior: "always_invoice",
      proration_date: date,
      // Rien ne change tant que la différence n'est pas payée.
      payment_behavior: "pending_if_incomplete",
      expand: ["latest_invoice"],
    }, {
      // Un double clic donne une seule facture. Un nouvel essai après un refus
      // part d'une autre dernière facture : jamais l'ancienne réponse.
      idempotencyKey: `niveau-${c.sub.id}-${c.item.price.id}-${niveau}-${formule}-${date}-${derniere}`,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    }) as any;
    if (maj.pending_update) {
      const confirmation = await paiementEnAttente(c, maj.latest_invoice);
      return confirmation ? { confirmation } : { error: t("niveau.ePaiement") };
    }
    // Pour la lecture dans Stripe ; le produit facturé, lui, fait foi.
    await c.stripe.subscriptions.update(c.sub.id, { metadata: { ...c.sub.metadata, niveau } }).catch(() => {});
    // L'état suit ce que Stripe a réellement enregistré.
    const devenu = estProMax(maj);
    if (devenu) await ouvrirProMax(c.fiche.id, maj.id);
    else await fermerProMax(c.fiche.id);
    await synchroniserAbonnement(c.fiche.id);
    revaliderPage("/espace-entreprise", "layout");
    return devenu === (niveau === "pro_max") ? { ok: true } : { error: t("niveau.eGenerique") };
  } catch (e) {
    const err = e as { type?: string; message?: string };
    const paiement = err?.type === "StripeCardError";
    if (!paiement) console.error("[niveau] changement refusé :", err?.message);
    return { error: t(paiement ? "niveau.ePaiement" : "niveau.eGenerique") };
  }
}
