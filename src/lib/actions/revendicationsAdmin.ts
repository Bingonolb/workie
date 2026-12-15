"use server";

import { revaliderPage } from "@/lib/revaliderPage";
import { createClient, getUser, getNiveauAal } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendRevendicationAcceptee, sendRevendicationRefusee } from "@/lib/email";
import { SITE_URL } from "@/lib/siteUrl";
import { getSecteursEnLigne } from "@/lib/secteursEnLigne";
import { domaineOfficiel, emailDuDomaine } from "@/lib/domaineEntreprise";
import { cantonValide, SECTORS } from "@/lib/types";
import type { FicheProposee } from "@/lib/actions/creationEntreprise";

async function exigerAdmin() {
  const [user, supabase, niveau] = await Promise.all([getUser(), createClient(), getNiveauAal()]);
  if (!user) throw new Error("Non authentifié");
  const { data } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (data?.role !== "admin") throw new Error("Accès refusé");
  if (niveau !== "aal2") throw new Error("Double authentification requise");
  return user;
}

export type DemandeAdmin = {
  id: string; statut: string; methode: string; cree_le: string;
  prenom: string; nom: string; fonction: string; telephone: string | null; email_pro: string;
  entreprise: { id: string; name: string; slug: string; sector: string; website_url: string | null } | null;
  /** Création : la fiche proposée, pas encore dans l'annuaire. */
  fiche: FicheProposee | null;
  /** L'adresse e-mail appartient au domaine du site (indice fort, pas une preuve pour une création). */
  domaineConcorde: boolean;
  /** Catégorie pas encore publiée : le paiement attendra son ouverture. */
  categorieFermee: boolean;
};

export async function listerRevendications(): Promise<{ demandes?: DemandeAdmin[]; error?: string }> {
  try {
    await exigerAdmin();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (createAdminClient().from("revendications" as any) as any)
      .select("id, statut, methode, cree_le, prenom, nom, fonction, telephone, email_pro, fiche, entreprise:companies(id, name, slug, sector, website_url)")
      .neq("statut", "annulee")
      .order("cree_le", { ascending: false })
      .limit(200);
    if (error) return { error: "Lecture impossible." };
    const enLigne = await getSecteursEnLigne();
    return {
      demandes: (data as Omit<DemandeAdmin, "domaineConcorde" | "categorieFermee">[]).map(d => {
        const site = d.entreprise?.website_url ?? d.fiche?.website_url ?? null;
        const secteur = d.entreprise?.sector ?? d.fiche?.sector ?? "";
        return { ...d, domaineConcorde: emailDuDomaine(d.email_pro, domaineOfficiel(site)), categorieFermee: !!secteur && !enLigne.includes(secteur) };
      }),
    };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** `motif` : envoyé à l'entreprise avec un refus. `note` reste interne. */
export async function deciderRevendication(id: string, accepter: boolean, note: string, motif = ""): Promise<{ error?: string }> {
  try {
    await exigerAdmin();
    if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Demande invalide." };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const revs = createAdminClient().from("revendications" as any) as any;
    const { data: r } = await revs.select("id, statut, prenom, email_pro, fiche, langue, entreprise:companies(name, slug, sector)").eq("id", id).maybeSingle();
    if (!r || r.statut !== "en_attente") return { error: "Cette demande n'attend plus de décision." };
    // Catégorie pas encore publiée : on valide, mais l'e-mail « activez
    // l'abonnement » attend son ouverture (bouton « Envoyer le lien de paiement »).
    const secteur: string | undefined = r.entreprise?.sector ?? r.fiche?.sector;
    const fermee = !!secteur && !(await getSecteursEnLigne()).includes(secteur);

    // Conditionnelle : un double clic, ou Accepter et Refuser en même temps,
    // ne décide qu'une fois et n'envoie qu'un e-mail.
    const { data: decidee, error: eDecision } = await revs.update({
      statut: accepter ? "verifiee" : "refusee",
      verifiee_le: accepter ? new Date().toISOString() : null,
      note_admin: note.trim().slice(0, 300) || null,
    }).eq("id", id).eq("statut", "en_attente").select("id");
    if (eDecision) return { error: "La décision n'a pas pu être enregistrée." };
    if (!decidee?.length) return { error: "Cette demande n'attend plus de décision." };

    // Revendication : lien vers la fiche. Création : lien vers le parcours, où
    // l'entreprise retrouve l'étape du paiement.
    const base = SITE_URL;
    const nomFiche: string | undefined = r.entreprise?.name ?? r.fiche?.name;
    // Le lien mène à la version du site dans la langue du demandeur.
    const prefixe = r.langue && r.langue !== "fr" ? `/${r.langue}` : "";
    // Le numéro de demande permet de la reprendre depuis n'importe quel navigateur.
    const lien = (r.entreprise ? `${base}${prefixe}/revendiquer/${r.entreprise.slug}` : `${base}${prefixe}/creer-entreprise`) + `?demande=${r.id}`;
    const creation = !r.entreprise;
    if (nomFiche && accepter && !fermee) await sendRevendicationAcceptee(r.email_pro, r.prenom, nomFiche, lien, r.langue, creation);
    else if (nomFiche && !accepter) await sendRevendicationRefusee(r.email_pro, r.prenom, nomFiche, r.langue, creation, String(motif ?? "").slice(0, 500));
    revaliderPage("/admin/revendications");
    return {};
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/**
 * Corriger la fiche proposée avant de l'accepter : une faute dans le nom, la
 * mauvaise catégorie, une description à resserrer. Seulement tant que la fiche
 * n'existe pas encore (avant le paiement).
 */
export async function corrigerFicheProposee(id: string, champs: Pick<FicheProposee, "name" | "sector" | "city" | "canton" | "website_url" | "description">): Promise<{ error?: string }> {
  try {
    await exigerAdmin();
    if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Demande invalide." };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const revs = createAdminClient().from("revendications" as any) as any;
    const { data: r } = await revs.select("id, statut, company_id, fiche").eq("id", id).maybeSingle();
    if (!r || r.company_id || !r.fiche || !["en_attente", "verifiee"].includes(r.statut)) return { error: "Cette fiche ne peut plus être modifiée ici." };
    const t = (x: unknown, max: number) => String(x ?? "").trim().slice(0, max);
    let site = t(champs.website_url, 300);
    if (site && !/^https?:\/\//i.test(site)) site = `https://${site}`;
    try { new URL(site); } catch { return { error: "Adresse du site invalide." }; }
    const fiche: FicheProposee = {
      ...(r.fiche as FicheProposee),
      name: t(champs.name, 120), sector: t(champs.sector, 80), city: t(champs.city, 80),
      canton: t(champs.canton, 3).toUpperCase(), website_url: site, description: t(champs.description, 3000),
    };
    if (fiche.name.length < 2) return { error: "Nom trop court." };
    if (!(SECTORS as readonly string[]).includes(fiche.sector)) return { error: "Catégorie inconnue." };
    if (!fiche.city) return { error: "Ville manquante." };
    if (!cantonValide(fiche.canton) || fiche.canton === "CH") return { error: "Canton invalide." };
    if (fiche.description.length < 80) return { error: "Description trop courte (80 caractères au moins)." };
    await revs.update({ fiche }).eq("id", id);
    revaliderPage("/admin/revendications");
    return {};
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/**
 * Renvoyer à une demande validée le lien pour activer l'abonnement : relance,
 * ou catégorie qui vient d'ouvrir.
 */
export async function renvoyerLienPaiement(id: string): Promise<{ error?: string }> {
  try {
    await exigerAdmin();
    if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Demande invalide." };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const revs = createAdminClient().from("revendications" as any) as any;
    const { data: r } = await revs.select("id, statut, prenom, email_pro, fiche, langue, entreprise:companies(name, slug, sector)").eq("id", id).maybeSingle();
    if (!r || r.statut !== "verifiee") return { error: "Seule une demande validée, pas encore payée, reçoit ce lien." };
    const secteur: string | undefined = r.entreprise?.sector ?? r.fiche?.sector;
    if (secteur && !(await getSecteursEnLigne()).includes(secteur)) return { error: "La catégorie n'est pas encore en ligne : le paiement reste fermé." };
    const nomFiche: string | undefined = r.entreprise?.name ?? r.fiche?.name;
    if (!nomFiche) return { error: "Fiche introuvable." };
    const prefixe = r.langue && r.langue !== "fr" ? `/${r.langue}` : "";
    const lien = (r.entreprise ? `${SITE_URL}${prefixe}/revendiquer/${r.entreprise.slug}` : `${SITE_URL}${prefixe}/creer-entreprise`) + `?demande=${r.id}`;
    await sendRevendicationAcceptee(r.email_pro, r.prenom, nomFiche, lien, r.langue, !r.entreprise);
    return {};
  } catch (e) {
    return { error: (e as Error).message };
  }
}
