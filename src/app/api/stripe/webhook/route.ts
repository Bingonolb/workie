import { revaliderPage } from "@/lib/revaliderPage";
import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { revalidateTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { activerAbonnementDepuisSession, activerCampagneDepuisSession } from "@/lib/activationAbonnement";
import { alignerProMax, fermerProMax, abonnementVivant } from "@/lib/proMax";
import { gestionnairesDe } from "@/lib/gestionnaires";
import { sendAbonnementFin } from "@/lib/email";

export async function POST(req: NextRequest) {
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
    console.error("[webhook] Stripe env vars missing");
    return NextResponse.json({ error: "Stripe not configured" }, { status: 500 });
  }
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const body = await req.text();
  const sig = req.headers.get("stripe-signature");

  if (!sig) return NextResponse.json({ error: "No signature" }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, sig, webhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const supabase = createAdminClient();

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;

        // Le pass penalite n'existe plus.
        //
        // La route qui creait la session est supprimee, donc plus aucune ne
        // peut arriver ici. La branche qui creditait le compte part avec : un
        // encaissement sans produit est le genre de code qu'on retrouve un
        // jour en production, paye par quelqu'un.

        // Paiement d'une campagne : elle part en diffusion immédiatement.
        //
        // Elle passait auparavant en « pending », c'est-à-dire en attente d'une
        // relecture humaine sans date annoncée. L'annonceur payait puis
        // attendait, ce qui est le meilleur moyen de le perdre. Le risque qui
        // justifiait ce blocage, une image inacceptable, se traite après coup :
        // deux signalements distincts mettent l'annonce en pause et préviennent
        // l'administration.
        if (session.mode === "payment" && session.metadata?.type === "ad_campaign") {
          await activerCampagneDepuisSession(session);
          break;
        }

        // Abonnement entreprise : la revendication vérifiée devient active.
        await activerAbonnementDepuisSession(stripe, session);
        break;
      }
      case "customer.subscription.updated": {
        // Stripe ne garantit pas l'ordre des avis et les renvoie jusqu'à trois
        // jours : on relit l'état actuel plutôt que l'instantané de l'avis.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const sub = await stripe.subscriptions.retrieve((event.data.object as any).id) as any;
        const companyId = sub.metadata?.company_id;
        if (!companyId) break;

        const active = abonnementVivant(sub);
        const periodEnd: number = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end ?? 0;
        const endsAt = periodEnd ? new Date(periodEnd * 1000).toISOString() : null;

        // Seul l'abonnement en titre de la fiche la modifie : un doublon résilié
        // ou un ancien abonnement ne touche à rien.
        const { error } = await supabase.from("companies").update({
          is_subscribed: active,
          subscription_ends_at: endsAt,
          subscription_cancel_at_period_end: sub.cancel_at_period_end ?? false,
        }).eq("id", companyId).eq("stripe_subscription_id", sub.id);
        if (error) throw new Error(`subscription.updated : ${error.message}`);
        // Pro Max suit l'abonnement en titre : passage, retour à Pro, impayé.
        const { data: enTitre } = await supabase.from("companies").select("id").eq("id", companyId).eq("stripe_subscription_id", sub.id).maybeSingle();
        if (enTitre) await alignerProMax(companyId, sub);
        break;
      }

      case "customer.subscription.deleted": {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const sub = event.data.object as any;
        const companyId = sub.metadata?.company_id;
        if (!companyId) break;

        // Seul l'abonnement en titre ferme la fiche : la résiliation d'un
        // doublon ne doit pas délier l'entreprise qui paie.
        const { data: fermee, error } = await supabase.from("companies").update({
          is_subscribed: false,
          // Le badge dit « tenue par l'entreprise » : il part avec l'abonnement.
          is_verified: false,
          stripe_subscription_id: null,
          subscription_ends_at: null,
        }).eq("id", companyId).eq("stripe_subscription_id", sub.id).select("id");
        if (error) throw new Error(`subscription.deleted : ${error.message}`);
        if (!fermee?.length) break;
        await fermerProMax(companyId, { sansEmail: true });
        // Un seul e-mail, qui dit la vérité : tout l'abonnement s'arrête.
        const [gens, { data: fiche }] = await Promise.all([
          gestionnairesDe(companyId),
          supabase.from("companies").select("name").eq("id", companyId).maybeSingle(),
        ]);
        await Promise.all(gens.map(g => sendAbonnementFin(g.email, g.prenom, fiche?.name ?? "Workie", g.langue)));

        // L'accès se ferme : la revendication s'arrête et le compte est délié.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const revs = supabase.from("revendications" as any) as any;
        await revs.update({ statut: "annulee" }).eq("company_id", companyId).eq("statut", "active");
        await supabase.from("profiles").update({ claimed_company_id: null }).eq("claimed_company_id", companyId);
        break;
      }
    }
    // Badge et fiche publique : sans ceci, ils restaient figés dans le cache
    // jusqu'à la prochaine invalidation, après un abonnement comme après une
    // résiliation. Événements rares, coût négligeable.
    if (event.type.startsWith("customer.subscription.") || event.type === "checkout.session.completed") {
      revalidateTag("companies", {});
      revaliderPage("/entreprise/[slug]", "page");
    }
  } catch (e) {
    console.error("[webhook] handler error:", e);
    // Erreur passagère (base, Stripe) : Stripe relancera. Les traitements sont
    // idempotents, une relance ne double rien.
    return NextResponse.json({ error: "retry" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
