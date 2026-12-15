"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUser, getIsAdmin } from "@/lib/supabase/server";
import { ficheGeree } from "@/lib/actions/espaceEntreprise";
import { candidaturesOuvertes } from "@/lib/ouverture";
import { ipVisiteur, limiteDepassee } from "@/lib/compteEntreprise";
import { createHash } from "node:crypto";
import { langueRequete, tRequete } from "@/i18n/requete";
import { sendCandidatureRecue, sendCandidatureAlerte, sendCandidatureNonRetenue } from "@/lib/email";
import { entrepriseRecoit } from "@/lib/candidatures";
import { ETAPES, type Etape } from "@/lib/etapesCandidature";

/*
 * Pro Max, première version : un candidat postule sur Workie, l'entreprise
 * reçoit, trie et répond.
 *
 * Toutes les lectures et écritures passent par ici, avec la clé de service et
 * des contrôles explicites : les tables et le stockage n'accordent aucun droit
 * aux comptes. Chaque fonction exportée est appelable depuis un navigateur :
 * chacune vérifie donc elle-même qui appelle.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_CV = 5 * 1024 * 1024;
const LIEN_CV_SECONDES = 300;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const table = (nom: "candidatures" | "candidatures_ouvertes") => createAdminClient().from(nom as any) as any;

function empreinteIp(ip: string): string {
  const sel = process.env.EMPREINTE_SEL ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  return createHash("sha256").update(`${sel}|ip|${ip}`).digest("hex").slice(0, 32);
}

const nettoyer = (v: FormDataEntryValue | null, max: number) => String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);

/** Une offre qui reçoit des candidatures sur Workie, ou null. */
async function offreOuverte(offreId: string) {
  if (!UUID.test(offreId)) return null;
  const { data } = await createAdminClient().from("job_offers")
    .select("id, title, company_id, is_active, expires_at, companies!inner(id, name, slug, masquee)")
    .eq("id", offreId).maybeSingle();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const o = data as any;
  if (!o || !o.is_active || o.companies?.masquee) return null;
  if (o.expires_at && new Date(o.expires_at).getTime() < Date.now()) return null;
  if (!(await entrepriseRecoit(o.company_id))) return null;
  return { id: o.id as string, titre: o.title as string, companyId: o.company_id as string, entreprise: o.companies.name as string };
}

export type EtatPostuler = { error?: string; ok?: boolean };

/** Envoyer une candidature : un CV en PDF, quelques lignes, l'accord du candidat. */
export async function postuler(_avant: EtatPostuler, form: FormData): Promise<EtatPostuler> {
  const t = await tRequete();
  try {
    if (!candidaturesOuvertes) return { error: t("postuler.eFerme") };
    const user = await getUser();
    if (!user) return { error: t("postuler.eConnexion") };

    const offre = await offreOuverte(String(form.get("offre") ?? ""));
    if (!offre) return { error: t("postuler.eOffre") };

    const prenom = nettoyer(form.get("prenom"), 80);
    const nom = nettoyer(form.get("nom"), 80);
    const email = nettoyer(form.get("email"), 254).toLowerCase();
    const telephone = nettoyer(form.get("telephone"), 40) || null;
    const message = nettoyer(form.get("message"), 2000) || null;
    if (!prenom || !nom) return { error: t("postuler.eNom") };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: t("postuler.eEmail") };
    if (telephone && !/^[+0-9 ().-]{6,40}$/.test(telephone)) return { error: t("postuler.eTelephone") };
    if (form.get("accord") !== "on") return { error: t("postuler.eAccord") };

    const fichier = form.get("cv");
    if (!(fichier instanceof File) || fichier.size === 0) return { error: t("postuler.eCv") };
    if (fichier.size > MAX_CV) return { error: t("postuler.eCvTaille") };
    const octets = new Uint8Array(await fichier.arrayBuffer());
    // Un vrai PDF commence par « %PDF- » : l'extension et le type annoncés se falsifient.
    if (!(octets[0] === 0x25 && octets[1] === 0x50 && octets[2] === 0x44 && octets[3] === 0x46 && octets[4] === 0x2d)) return { error: t("postuler.eCvFormat") };

    const ip = ipVisiteur(await headers());
    if (await limiteDepassee([[`postuler:compte:${user.id}`, 30], [`postuler:ip:${empreinteIp(ip)}`, 60]])) return { error: t("postuler.eLimite") };

    const { data: deja } = await table("candidatures").select("id").eq("offre_id", offre.id).eq("candidat_id", user.id).maybeSingle();
    if (deja) return { error: t("postuler.eDeja") };

    const chemin = `${user.id}/${crypto.randomUUID()}.pdf`;
    const stockage = createAdminClient().storage.from("cv");
    const { error: eEnvoi } = await stockage.upload(chemin, octets, { contentType: "application/pdf", upsert: false });
    if (eEnvoi) return { error: t("postuler.eGenerique") };

    const cvNom = (fichier.name || "cv.pdf").replace(/[^\p{L}\p{N} ._()-]/gu, "_").slice(0, 120);
    const langue = await langueRequete();
    const { error: eInsert } = await table("candidatures").insert({
      offre_id: offre.id, company_id: offre.companyId, candidat_id: user.id,
      prenom, nom, email, telephone, message, cv_chemin: chemin, cv_nom: cvNom, cv_taille: fichier.size, langue,
    });
    if (eInsert) {
      // Le fichier ne reste jamais seul : sans ligne, personne ne pourrait l'effacer.
      await stockage.remove([chemin]);
      return { error: eInsert.code === "23505" ? t("postuler.eDeja") : t("postuler.eGenerique") };
    }

    await Promise.all([
      sendCandidatureRecue(email, prenom, offre.titre, offre.entreprise, langue),
      destinatairesEntreprise(offre.companyId).then(liste => Promise.all(liste.map(d => sendCandidatureAlerte(d.email, offre.titre, `${prenom} ${nom}`, d.langue)))),
    ]);
    // Pas de revalidatePath ici : il rafraîchirait aussi cette page, qui
    // afficherait « déjà postulé » à la place de la confirmation. « Mes
    // candidatures » n'est jamais en cache.
    return { ok: true };
  } catch {
    return { error: t("postuler.eGenerique") };
  }
}

/** Les comptes qui gèrent la fiche : ce sont eux que l'on prévient. */
async function destinatairesEntreprise(companyId: string): Promise<{ email: string; langue: string }[]> {
  const { data } = await createAdminClient().from("profiles").select("email").eq("claimed_company_id", companyId);
  return (data ?? []).filter(p => p.email).map(p => ({ email: p.email as string, langue: "fr" }));
}

export type CandidatureCandidat = {
  id: string; etape: Etape; cree_le: string; maj_le: string; cv_nom: string;
  offre: { id: string; titre: string } | null; entreprise: { nom: string; slug: string | null } | null;
};

/** Les candidatures du compte connecté. */
export async function mesCandidatures(): Promise<CandidatureCandidat[]> {
  const user = await getUser();
  if (!user) return [];
  const { data } = await table("candidatures")
    .select("id, etape, cree_le, maj_le, cv_nom, job_offers(id, title), companies(name, slug)")
    .eq("candidat_id", user.id).order("cree_le", { ascending: false }).limit(200);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((data ?? []) as any[]).map(c => ({
    id: c.id, etape: c.etape, cree_le: c.cree_le, maj_le: c.maj_le, cv_nom: c.cv_nom,
    offre: c.job_offers ? { id: c.job_offers.id, titre: c.job_offers.title } : null,
    entreprise: c.companies ? { nom: c.companies.name, slug: c.companies.slug } : null,
  }));
}

/** Retirer sa candidature : la ligne et le CV disparaissent, pour de bon. */
export async function retirerCandidature(id: string): Promise<{ error?: string }> {
  const t = await tRequete();
  const user = await getUser();
  if (!user || !UUID.test(id)) return { error: t("postuler.eGenerique") };
  const { data: c } = await table("candidatures").select("id, cv_chemin").eq("id", id).eq("candidat_id", user.id).maybeSingle();
  if (!c) return { error: t("postuler.eGenerique") };
  const { error } = await table("candidatures").delete().eq("id", id).eq("candidat_id", user.id);
  if (error) return { error: t("postuler.eGenerique") };
  await createAdminClient().storage.from("cv").remove([c.cv_chemin]);
  revalidatePath("/mes-candidatures");
  return {};
}

export type CandidatureEntreprise = {
  id: string; etape: Etape; cree_le: string; prenom: string; nom: string; email: string;
  telephone: string | null; message: string | null; cv_nom: string; offre: { id: string; titre: string } | null;
};

/** Les candidatures reçues par la fiche gérée (ou vue par un admin). */
export async function candidaturesRecues(): Promise<CandidatureEntreprise[] | null> {
  const fiche = await ficheGeree();
  if (!fiche) return null;
  const { data } = await table("candidatures")
    .select("id, etape, cree_le, prenom, nom, email, telephone, message, cv_nom, job_offers(id, title)")
    .eq("company_id", fiche.id).order("cree_le", { ascending: false }).limit(500);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((data ?? []) as any[]).map(c => ({
    id: c.id, etape: c.etape, cree_le: c.cree_le, prenom: c.prenom, nom: c.nom, email: c.email,
    telephone: c.telephone, message: c.message, cv_nom: c.cv_nom,
    offre: c.job_offers ? { id: c.job_offers.id, titre: c.job_offers.title } : null,
  }));
}

/**
 * Un lien de lecture du CV, valable cinq minutes. Pour le candidat lui-même,
 * ou pour l'entreprise visée : personne d'autre, pas même par une adresse
 * devinée, puisque le stockage refuse tout accès direct.
 */
export async function lienCv(id: string): Promise<{ url?: string; error?: string }> {
  const t = await tRequete();
  const user = await getUser();
  if (!user || !UUID.test(id)) return { error: t("postuler.eGenerique") };
  const { data: c } = await table("candidatures").select("id, cv_chemin, candidat_id, company_id, etape").eq("id", id).maybeSingle();
  if (!c) return { error: t("postuler.eGenerique") };
  let autorise = c.candidat_id === user.id;
  if (!autorise) {
    const fiche = await ficheGeree();
    autorise = !!fiche && fiche.id === c.company_id;
  }
  if (!autorise) return { error: t("postuler.eGenerique") };
  const { data, error } = await createAdminClient().storage.from("cv").createSignedUrl(c.cv_chemin, LIEN_CV_SECONDES);
  if (error || !data?.signedUrl) return { error: t("postuler.eGenerique") };
  // Ouvert par l'entreprise : la candidature passe d'elle-même « en examen ».
  if (c.candidat_id !== user.id && c.etape === "recue") {
    await table("candidatures").update({ etape: "examen", maj_le: new Date().toISOString() }).eq("id", id).eq("etape", "recue");
    revalidatePath("/espace-entreprise/candidatures");
  }
  return { url: data.signedUrl };
}

/** L'entreprise fait avancer une candidature. « Non retenue » prévient le candidat. */
export async function changerEtape(id: string, etape: string): Promise<{ error?: string }> {
  const t = await tRequete();
  if (!UUID.test(id) || !(ETAPES as readonly string[]).includes(etape)) return { error: t("postuler.eGenerique") };
  const fiche = await ficheGeree();
  if (!fiche) return { error: t("postuler.eGenerique") };
  const { data: c } = await table("candidatures")
    .select("id, etape, email, prenom, langue, job_offers(title)")
    .eq("id", id).eq("company_id", fiche.id).maybeSingle();
  if (!c) return { error: t("postuler.eGenerique") };
  if (c.etape === etape) return {};
  const { error } = await table("candidatures").update({ etape, maj_le: new Date().toISOString() }).eq("id", id).eq("company_id", fiche.id);
  if (error) return { error: t("postuler.eGenerique") };
  // Un « non » se dit toujours, et une seule fois : jamais un silence.
  // La marque est posée avant l'envoi, sous condition : deux clics rapides ou
  // un aller-retour d'étape n'envoient jamais un second refus.
  if (etape === "non_retenue" && !fiche.vueAdmin) {
    const { data: marque } = await table("candidatures").update({ refus_envoye: true })
      .eq("id", id).eq("refus_envoye", false).select("id").maybeSingle();
    if (marque) await sendCandidatureNonRetenue(c.email, c.prenom, c.job_offers?.title ?? "", fiche.name, c.langue);
  }
  revalidatePath("/espace-entreprise/candidatures");
  return {};
}

/** Admin : ouvrir ou fermer la réception des candidatures pour une fiche (pilotes). */
export async function basculerReception(companyId: string, ouvrir: boolean): Promise<{ error?: string }> {
  const user = await getUser();
  if (!user || !UUID.test(companyId) || !(await getIsAdmin())) return { error: "Accès refusé." };
  const { error } = ouvrir
    ? await table("candidatures_ouvertes").upsert({ company_id: companyId })
    : await table("candidatures_ouvertes").delete().eq("company_id", companyId);
  if (error) return { error: error.message };
  revalidatePath(`/admin/company/${companyId}`);
  return {};
}
