import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendAbonnementActif, sendAlerteAdmin } from "@/lib/email";
import { creerFicheDepuisDemande } from "@/lib/creationFiche";
import { estProMax, ouvrirProMax } from "@/lib/proMax";

/**
 * Active l'abonnement entreprise d'une session Stripe payée.
 *
 * Appelée par deux chemins, qui peuvent se croiser : le webhook de Stripe, et
 * la page de retour après paiement (qui interroge Stripe elle-même pour ne pas
 * laisser un client qui vient de payer devant une page d'attente). L'opération
 * est donc idempotente : la demande ne passe à « active » qu'une fois, et seul
 * ce passage envoie l'e-mail de confirmation.
 *
 * Rend l'identifiant de la fiche activée, ou null si la session ne correspond
 * à rien d'activable.
 */
/**
 * Une session payée qui n'active rien : l'abonnement ne doit pas continuer à
 * encaisser. Sauf s'il est déjà celui d'une fiche (l'autre chemin vient de
 * l'activer) : alors tout va bien, on renvoie cette fiche.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function echecApresPaiement(stripe: Stripe, sub: any, revId: string, raison: string, contact?: string): Promise<string | null> {
  const supabase = createAdminClient();
  const { data: rattachee } = await supabase.from("companies").select("id").eq("stripe_subscription_id", sub.id).maybeSingle();
  if (rattachee?.id) return null;
  console.error("[abonnement] payé sans activation :", raison, revId, sub.id);
  await stripe.subscriptions.cancel(sub.id).catch(() => {});
  await sendAlerteAdmin(`paiement reçu, rien activé (${raison})`, [
    `Demande ${revId}, abonnement Stripe ${sub.id}, résilié automatiquement.`,
    contact ? `Contact : ${contact}.` : "Contact : voir la demande.",
    "À rembourser à la main, puis à reprendre avec la personne.",
  ]);
  return null;
}

export async function activerAbonnementDepuisSession(stripe: Stripe, session: Stripe.Checkout.Session): Promise<string | null> {
  if (session.mode !== "subscription" || !session.subscription) return null;
  // Payée, ou sans montant dû (essai) : rien d'autre n'ouvre l'espace.
  if (session.status !== "complete" || (session.payment_status !== "paid" && session.payment_status !== "no_payment_required")) return null;

  const supabase = createAdminClient();
  const revId = session.metadata?.revendication_id;
  const userId = session.metadata?.user_id;
  // Tout abonnement entreprise naît d'une demande vérifiée : sans elle, rien.
  if (!revId || !userId) return null;

  const subId = typeof session.subscription === "string" ? session.subscription : session.subscription.id;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let sub = await stripe.subscriptions.retrieve(subId) as any;
  // Une vieille session payée ne rouvre jamais un abonnement résilié ou impayé :
  // c'est l'abonnement qui doit être vivant, pas seulement le paiement passé.
  // Une activation exige un abonnement payé : un impayé ne (ré)ouvre jamais une fiche.
  if (sub.status !== "active" && sub.status !== "trialing") return null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const revs = supabase.from("revendications" as any) as any;
  const { data: rev } = await revs.select("prenom, email_pro, user_id, company_id, langue, statut").eq("id", revId).maybeSingle();
  if (!rev || rev.user_id !== userId) return null;
  const creation = session.metadata?.type === "creation_entreprise";
  let companyId: string | null = creation ? null : session.client_reference_id;

  // Seule une demande acceptée s'active. Une demande déjà active n'est rejouée
  // (webhook et page de retour qui se croisent) que pour ce même abonnement.
  if (rev.statut === "active") {
    const id = (rev.company_id as string | null) ?? companyId;
    const { data: c } = id ? await supabase.from("companies").select("stripe_subscription_id").eq("id", id).maybeSingle() : { data: null };
    if ((c as { stripe_subscription_id?: string | null } | null)?.stripe_subscription_id === sub.id) {
      // Rejoué : si la réception n'avait pas pu s'ouvrir au premier passage,
      // elle s'ouvre maintenant (idempotent).
      if (id && estProMax(sub)) await ouvrirProMax(id, sub.id, { sansEmail: true });
      return id;
    }
    // Un second paiement pour une demande déjà active.
    return echecApresPaiement(stripe, sub, revId, "demande déjà active", rev.email_pro);
  }
  if (rev.statut !== "verifiee") return echecApresPaiement(stripe, sub, revId, `demande ${rev.statut}`, rev.email_pro);

  // Création d'entreprise : la fiche naît maintenant, payée, une seule fois.
  if (creation) {
    companyId = sub.metadata?.company_id || await creerFicheDepuisDemande(revId, userId);
    if (!companyId) {
      // Payé, mais la fiche n'a pas pu naître. Si l'autre chemin l'a créée et
      // activée entre-temps, rien à faire ; sinon résiliation et alerte.
      const { data: relue } = await revs.select("company_id, statut").eq("id", revId).maybeSingle();
      if (relue?.company_id && relue.statut === "active") return relue.company_id as string;
      return echecApresPaiement(stripe, sub, revId, "fiche non créée", rev.email_pro);
    }
    if (sub.metadata?.company_id !== companyId) {
      sub = await stripe.subscriptions.update(sub.id, { metadata: { ...sub.metadata, company_id: companyId } });
    }
  } else if (rev.company_id !== companyId) {
    return echecApresPaiement(stripe, sub, revId, "fiche différente de la demande", rev.email_pro);
  }
  if (!companyId) return null;

  // Deuxième abonnement sur une fiche déjà abonnée (deux paiements au même
  // instant) : il est résilié tout de suite, pour qu'il ne se renouvelle
  // jamais. Le premier reste. Le remboursement du doublon se fait à la main.
  const { data: actuelle } = await supabase.from("companies").select("is_subscribed, stripe_subscription_id").eq("id", companyId).maybeSingle();
  const deja = actuelle as { is_subscribed?: boolean; stripe_subscription_id?: string | null } | null;
  if (deja?.is_subscribed && deja.stripe_subscription_id && deja.stripe_subscription_id !== sub.id) {
    return echecApresPaiement(stripe, sub, revId, "fiche déjà abonnée", rev.email_pro);
  }

  const periodEnd: number = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end ?? 0;
  const { error: subErr } = await supabase.from("companies").update({
    is_subscribed: true,
    is_verified: true,
    stripe_customer_id: typeof session.customer === "string" ? session.customer : null,
    stripe_subscription_id: sub.id,
    subscription_ends_at: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
    subscription_cancel_at_period_end: false,
  }).eq("id", companyId);
  if (subErr) {
    console.error("[abonnement] activation échouée :", subErr.message);
    return null;
  }

  await supabase.from("profiles").update({ claimed_company_id: companyId }).eq("id", userId);
  // Pro Max : la réception des candidatures s'ouvre avec le paiement.
  if (estProMax(sub)) await ouvrirProMax(companyId, sub.id, { sansEmail: true });
  // Le passage à « active » ne réussit qu'une fois : il décide de l'e-mail.
  const { data: passee } = await revs.update({ statut: "active", activee_le: new Date().toISOString() })
    .eq("id", revId).eq("statut", "verifiee").select("id");
  if (passee?.length) {
    const { data: c } = await supabase.from("companies").select("name, slug").eq("id", companyId).maybeSingle();
    const fiche = creation && c?.slug ? { slug: c.slug } : undefined;
    await sendAbonnementActif(rev.email_pro, rev.prenom, c?.name ?? "Workie", rev.langue, fiche, estProMax(sub));
  }
  return companyId;
}

/**
 * Paiement d'une campagne : elle part en diffusion. Même double chemin que
 * l'abonnement (webhook et retour de paiement), même idempotence : seule une
 * campagne encore « à payer » change d'état.
 */
export async function activerCampagneDepuisSession(session: Stripe.Checkout.Session, userId?: string): Promise<boolean> {
  if (session.mode !== "payment" || session.metadata?.type !== "ad_campaign" || session.payment_status !== "paid") return false;
  const campaignId = session.metadata.campaign_id ?? session.client_reference_id;
  if (!campaignId) return false;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q = (createAdminClient().from("ad_campaigns") as any).update({
    status: "active", stripe_session_id: session.id, paid_at: new Date().toISOString(),
  }).eq("id", campaignId).eq("status", "payment_pending");
  if (userId) q = q.eq("user_id", userId);
  const { error } = await q;
  if (error) console.error("[campagne] activation échouée :", error.message);
  return !error;
}
