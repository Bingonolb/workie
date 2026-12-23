"use server";

import { headers } from "next/headers";
import { revalidateTag } from "next/cache";
import { revaliderPage } from "@/lib/revaliderPage";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUser, getIsAdmin, getNiveauAal } from "@/lib/supabase/server";
import { ficheGeree } from "@/lib/actions/espaceEntreprise";
import { candidaturesOuvertes } from "@/lib/ouverture";
import { ipVisiteur, limiteDepassee } from "@/lib/compteEntreprise";
import { createHash } from "node:crypto";
import { langueRequete, tRequete } from "@/i18n/requete";
import { sendCandidatureRecue, sendCandidatureAlerte, sendCandidatureNonRetenue } from "@/lib/email";
import { entrepriseRecoit, accesDepuis, lettreRequise } from "@/lib/candidatures";
import { gestionnairesDe } from "@/lib/gestionnaires";
import { ETAPES, type Etape } from "@/lib/etapesCandidature";
import { lirePdf, MAX_ENVOI, type ErreurPdf } from "@/lib/pdfCandidature";
import type { CleMessage } from "@/i18n/traduire";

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
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const table = (nom: "candidatures" | "candidatures_ouvertes" | "cv_consultations" | "journal_admin") => createAdminClient().from(nom as any) as any;

/** L'admin, code à 6 chiffres compris : seul à voir les chiffres Pro Max et à ouvrir un pilote. */
async function adminConfirme(): Promise<boolean> {
  const user = await getUser();
  if (!user) return false;
  const [estAdmin, niveau] = await Promise.all([getIsAdmin(), getNiveauAal()]);
  return estAdmin && niveau === "aal2";
}

const ERREUR_CV: Record<ErreurPdf, CleMessage> = { vide: "postuler.eCv", taille: "postuler.eCvTaille", format: "postuler.eCvFormat", actif: "postuler.eCvActif" };
const ERREUR_LETTRE: Record<ErreurPdf, CleMessage> = { vide: "postuler.eCv", taille: "postuler.eLettreTaille", format: "postuler.eLettreFormat", actif: "postuler.eLettreActif" };

function empreinteIp(ip: string): string {
  const sel = process.env.EMPREINTE_SEL ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  return createHash("sha256").update(`${sel}|ip|${ip}`).digest("hex").slice(0, 32);
}

/** Une ligne : sans saut de ligne, qui n'a rien à faire dans un nom ou une adresse. */
const ligne = (v: FormDataEntryValue | null, max: number) => nettoyer(v, max * 2).replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim().slice(0, max);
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

/** `champ` : le document refusé, que le formulaire doit retirer. */
export type EtatPostuler = { error?: string; ok?: boolean; champ?: "cv" | "lettre" };

/** Envoyer une candidature : un CV en PDF, quelques lignes, l'accord du candidat. */
export async function postuler(_avant: EtatPostuler, form: FormData): Promise<EtatPostuler> {
  const t = await tRequete();
  try {
    if (!candidaturesOuvertes) return { error: t("postuler.eFerme") };
    const user = await getUser();
    if (!user) return { error: t("postuler.eConnexion") };
    // Les e-mails de Workie ne partent qu'à une adresse confirmée.
    if (!user.email || !user.email_confirmed_at) return { error: t("postuler.eEmailCompte") };

    const offre = await offreOuverte(String(form.get("offre") ?? ""));
    if (!offre) return { error: t("postuler.eOffre") };

    const prenom = ligne(form.get("prenom"), 80);
    const nom = ligne(form.get("nom"), 80);
    const email = ligne(form.get("email"), 254).toLowerCase();
    const telephone = ligne(form.get("telephone"), 40) || null;
    const message = nettoyer(form.get("message"), 2000) || null;
    if (!prenom || !nom) return { error: t("postuler.eNom") };
    // Strict : cette adresse finit dans un lien « mailto: » chez l'entreprise,
    // où « ?bcc=… » ajouterait un destinataire caché.
    if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email) || email.includes("%")) return { error: t("postuler.eEmail") };
    if (telephone && !/^[+0-9 ().-]{6,40}$/.test(telephone)) return { error: t("postuler.eTelephone") };
    if (form.get("accord") !== "on") return { error: t("postuler.eAccord") };

    const ip = ipVisiteur(await headers());
    // Par compte, par adresse IP, et par entreprise : quelques comptes ne
    // peuvent ni remplir le stockage ni noyer la boîte d'une entreprise.
    if (await limiteDepassee([[`postuler:compte:${user.id}`, 30], [`postuler:ip:${empreinteIp(ip)}`, 60], [`postuler:fiche:${offre.companyId}`, 150]])) return { error: t("postuler.eLimite") };

    const cv = await lirePdf(form.get("cv"));
    if (cv && "erreur" in cv) return { error: t(ERREUR_CV[cv.erreur]), champ: "cv" };
    const lettre = await lirePdf(form.get("lettre"));
    if (lettre && "erreur" in lettre) return { error: t(ERREUR_LETTRE[lettre.erreur]), champ: "lettre" };
    // Une fonction Vercel refuse toute requête au-delà de 4,5 Mo : les deux
    // documents ensemble restent sous MAX_ENVOI (le navigateur le vérifie aussi).
    if ((cv && "taille" in cv ? cv.taille : 0) + (lettre && "taille" in lettre ? lettre.taille : 0) > MAX_ENVOI) return { error: t("postuler.eTailleTotale") };
    const reprendre = !cv && form.get("reprendre") === "1";
    if (!cv && !reprendre) return { error: t("postuler.eCv") };
    if (!lettre && await lettreRequise(offre.companyId)) return { error: t("postuler.eLettre") };


    const { data: deja } = await table("candidatures").select("id").eq("offre_id", offre.id).eq("candidat_id", user.id).maybeSingle();
    if (deja) return { error: t("postuler.eDeja") };

    const stockage = createAdminClient().storage.from("cv");
    const cheminCv = `${user.id}/${crypto.randomUUID()}.pdf`;
    let cvNom: string, cvTaille: number;
    if (cv) {
      const { error } = await stockage.upload(cheminCv, cv.octets, { contentType: "application/pdf", upsert: false });
      if (error) return { error: t("postuler.eGenerique") };
      cvNom = cv.nom; cvTaille = cv.taille;
    } else {
      // Reprendre le CV de la dernière candidature : une copie, pour que
      // chaque candidature s'efface seule, sans emporter celui d'une autre.
      const dernier = await dernierCvDe(user.id);
      if (!dernier) return { error: t("postuler.eCv") };
      const { error } = await stockage.copy(dernier.chemin, cheminCv);
      if (error) return { error: t("postuler.eGenerique") };
      cvNom = dernier.nom; cvTaille = dernier.taille;
    }
    const cheminLettre = lettre ? `${user.id}/${crypto.randomUUID()}.pdf` : null;
    if (lettre && cheminLettre) {
      const { error } = await stockage.upload(cheminLettre, lettre.octets, { contentType: "application/pdf", upsert: false });
      if (error) { await stockage.remove([cheminCv]); return { error: t("postuler.eGenerique") }; }
    }
    const fichiers = cheminLettre ? [cheminCv, cheminLettre] : [cheminCv];

    const langue = await langueRequete();
    const { error: eInsert } = await table("candidatures").insert({
      offre_id: offre.id, offre_titre: offre.titre, company_id: offre.companyId, candidat_id: user.id,
      prenom, nom, email, telephone, message, cv_chemin: cheminCv, cv_nom: cvNom, cv_taille: cvTaille,
      lettre_chemin: cheminLettre, lettre_nom: lettre && !("erreur" in lettre) ? lettre.nom : null, lettre_taille: lettre && !("erreur" in lettre) ? lettre.taille : null,
      langue,
    });
    if (eInsert) {
      // Les fichiers ne restent jamais seuls : sans ligne, personne ne pourrait les effacer.
      await stockage.remove(fichiers);
      return { error: eInsert.code === "23505" ? t("postuler.eDeja") : t("postuler.eGenerique") };
    }

    await Promise.all([
      sendCandidatureRecue(user.email, prenom, offre.titre, offre.entreprise, langue),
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

/** Le CV de la dernière candidature du compte, pour le reprendre sans le renvoyer. */
async function dernierCvDe(userId: string): Promise<{ chemin: string; nom: string; taille: number; le: string; telephone: string | null } | null> {
  const { data } = await table("candidatures").select("cv_chemin, cv_nom, cv_taille, cree_le, telephone")
    .eq("candidat_id", userId).order("cree_le", { ascending: false }).limit(1).maybeSingle();
  return data ? { chemin: data.cv_chemin, nom: data.cv_nom, taille: Number(data.cv_taille), le: data.cree_le, telephone: data.telephone } : null;
}

/** Ce que le formulaire peut reprendre : le nom du dernier CV (jamais son chemin) et le téléphone. */
export async function reprisePossible(): Promise<{ cvNom: string; le: string; telephone: string | null } | null> {
  const user = await getUser();
  if (!user) return null;
  const d = await dernierCvDe(user.id);
  return d ? { cvNom: d.nom, le: d.le, telephone: d.telephone } : null;
}

/** Les comptes qui gèrent la fiche, à leur adresse vérifiée et dans leur langue : ce sont eux que l'on prévient. */
const destinatairesEntreprise = gestionnairesDe;

export type CandidatureCandidat = {
  id: string; etape: Etape; cree_le: string; maj_le: string; cv_nom: string; lettre_nom: string | null;
  /** Première lecture du CV par l'entreprise (jamais par l'administration). */
  lu_le: string | null;
  offre: { id: string; titre: string } | null; offreTitre: string | null; entreprise: { nom: string; slug: string | null } | null;
};

/** Les candidatures du compte connecté. */
export async function mesCandidatures(): Promise<CandidatureCandidat[]> {
  const user = await getUser();
  if (!user) return [];
  const { data } = await table("candidatures")
    .select("id, etape, cree_le, maj_le, lu_le, cv_nom, lettre_nom, offre_titre, job_offers(id, title, is_active, expires_at), companies(name, slug)")
    .eq("candidat_id", user.id).order("cree_le", { ascending: false }).limit(200);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lignes = (data ?? []) as any[];
  return lignes.map(c => ({
    id: c.id, etape: c.etape, cree_le: c.cree_le, maj_le: c.maj_le, cv_nom: c.cv_nom, lettre_nom: c.lettre_nom ?? null,
    lu_le: c.lu_le ?? null,
    offre: c.job_offers?.is_active && (!c.job_offers.expires_at || new Date(c.job_offers.expires_at).getTime() > Date.now()) ? { id: c.job_offers.id, titre: c.job_offers.title } : null,
    offreTitre: c.job_offers?.title ?? c.offre_titre ?? null,
    entreprise: c.companies ? { nom: c.companies.name, slug: c.companies.slug } : null,
  }));
}

/** Retirer sa candidature : la ligne et le CV disparaissent, pour de bon. */
export async function retirerCandidature(id: string): Promise<{ error?: string }> {
  const t = await tRequete();
  const user = await getUser();
  if (!user || !UUID.test(id)) return { error: t("postuler.eGenerique") };
  const { data: c } = await table("candidatures").select("id, cv_chemin, lettre_chemin").eq("id", id).eq("candidat_id", user.id).maybeSingle();
  if (!c) return { error: t("postuler.eGenerique") };
  const { error } = await table("candidatures").delete().eq("id", id).eq("candidat_id", user.id);
  if (error) return { error: t("postuler.eGenerique") };
  await createAdminClient().storage.from("cv").remove([c.cv_chemin, c.lettre_chemin].filter(Boolean));
  revaliderPage("/mes-candidatures");
  return {};
}

export type CandidatureEntreprise = {
  id: string; etape: Etape; cree_le: string; prenom: string; nom: string;
  /** Absent en vue admin : coordonnées, message et note restent à l'entreprise. */
  email: string | null;
  telephone: string | null; message: string | null; cv_nom: string; lettre_nom: string | null;
  offre: { id: string; titre: string } | null; offreTitre: string | null;
  /** Le refus est déjà parti : le choisir à nouveau n'écrit plus au candidat. */
  refusEnvoye: boolean;
  /** Note privée de l'entreprise. Jamais envoyée au candidat. */
  note: string | null;
};

/**
 * Les candidatures reçues par la fiche gérée. En vue admin (support) : les
 * noms, les offres et les étapes seulement ; jamais les coordonnées, les
 * messages, les notes ni les documents. Chaque affichage admin est inscrit au
 * journal.
 */
export async function candidaturesRecues(): Promise<CandidatureEntreprise[] | null> {
  const fiche = await ficheGeree();
  if (!fiche) return null;
  const admin = !!fiche.vueAdmin;
  const colonnes = admin
    ? "id, etape, cree_le, prenom, nom, cv_nom, lettre_nom, offre_titre, refus_envoye, job_offers(id, title)"
    : "id, etape, cree_le, prenom, nom, email, telephone, message, cv_nom, lettre_nom, offre_titre, refus_envoye, note_interne, job_offers(id, title)";
  let requete = table("candidatures").select(colonnes).eq("company_id", fiche.id);
  if (!admin) {
    const depuis = await accesDepuis(fiche.id);
    if (depuis) requete = requete.gte("cree_le", depuis);
  }
  const { data, error } = await requete.order("cree_le", { ascending: false }).limit(500);
  if (error) return null;
  if (admin) {
    const user = await getUser();
    await table("journal_admin").insert({ admin_id: user?.id, action: "candidatures.voir_boite", cible: fiche.id, details: { n: data?.length ?? 0 }, origine: "service_role" });
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((data ?? []) as any[]).map(c => ({
    id: c.id, etape: c.etape, cree_le: c.cree_le, prenom: c.prenom, nom: c.nom, email: c.email ?? null,
    telephone: c.telephone ?? null, message: c.message ?? null, cv_nom: c.cv_nom, lettre_nom: c.lettre_nom ?? null,
    offre: c.job_offers ? { id: c.job_offers.id, titre: c.job_offers.title } : null,
    offreTitre: c.job_offers?.title ?? c.offre_titre ?? null,
    refusEnvoye: !!c.refus_envoye,
    note: c.note_interne ?? null,
  }));
}

/** L'entreprise écrit une note privée sur un dossier. La vue admin lit, n'écrit pas. */
/** L'entreprise décide si la lettre de motivation est obligatoire. */
export async function reglerLettre(requise: boolean): Promise<{ error?: string }> {
  const t = await tRequete();
  const fiche = await ficheGeree();
  if (!fiche || fiche.vueAdmin) return { error: t("cand.lettreErreur") };
  const { data, error } = await table("candidatures_ouvertes").update({ lettre_requise: requise === true }).eq("company_id", fiche.id).select("company_id");
  return error || !data?.length ? { error: t("cand.lettreErreur") } : {};
}

export async function enregistrerNote(id: string, note: string): Promise<{ error?: string }> {
  const t = await tRequete();
  if (!UUID.test(id)) return { error: t("postuler.eGenerique") };
  const fiche = await ficheGeree();
  if (!fiche || fiche.vueAdmin) return { error: t("postuler.eGenerique") };
  const texte = String(note ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, 2000) || null;
  const depuis = await accesDepuis(fiche.id);
  const { data, error } = await table("candidatures").update({ note_interne: texte }).eq("id", id).eq("company_id", fiche.id).gte("cree_le", depuis ?? "1970-01-01").select("id");
  return error || !data?.length ? { error: t("postuler.eGenerique") } : {};
}

/** L'entreprise fait avancer une candidature. « Non retenue » prévient le candidat. */
export async function changerEtape(id: string, etape: string): Promise<{ error?: string }> {
  const t = await tRequete();
  if (!UUID.test(id) || !(ETAPES as readonly string[]).includes(etape)) return { error: t("postuler.eGenerique") };
  const fiche = await ficheGeree();
  // La vue admin regarde, elle ne décide pas pour l'entreprise.
  if (!fiche || fiche.vueAdmin) return { error: t("postuler.eGenerique") };
  const { data: c } = await table("candidatures")
    .select("id, etape, email, prenom, langue, candidat_id, offre_titre, job_offers(title)")
    .eq("id", id).eq("company_id", fiche.id).gte("cree_le", (await accesDepuis(fiche.id)) ?? "1970-01-01").maybeSingle();
  if (!c) return { error: t("postuler.eGenerique") };
  // « Non retenue » déjà choisie mais réponse pas partie : on la renvoie.
  if (c.etape === etape && etape !== "non_retenue") return {};
  const { error } = c.etape === etape ? { error: null } : await table("candidatures").update({ etape, maj_le: new Date().toISOString() }).eq("id", id).eq("company_id", fiche.id);
  if (error) return { error: t("postuler.eGenerique") };
  // Un « non » se dit toujours, et une seule fois : jamais un silence.
  // La marque est posée avant l'envoi, sous condition : deux clics rapides ou
  // un aller-retour d'étape n'envoient jamais un second refus.
  if (etape === "non_retenue") {
    const { data: marque } = await table("candidatures").update({ refus_envoye: true })
      .eq("id", id).eq("refus_envoye", false).select("id").maybeSingle();
    // Le refus part à l'adresse vérifiée du compte, pas à celle saisie dans
    // le formulaire : Workie n'écrit jamais à une adresse que personne n'a confirmée.
    const { data: compte } = marque ? await createAdminClient().auth.admin.getUserById(c.candidat_id) : { data: null };
    const parti = marque && compte?.user?.email && compte.user.email_confirmed_at
      ? await sendCandidatureNonRetenue(compte.user.email, c.prenom, c.job_offers?.title ?? c.offre_titre ?? "", fiche.name, c.langue)
      : false;
    // Pas parti : la marque est retirée, pour qu'un nouvel essai réécrive au
    // candidat, et l'entreprise le sait.
    if (marque && !parti) {
      await table("candidatures").update({ refus_envoye: false }).eq("id", id);
      return { error: t("cand.eRefusNonParti") };
    }
  }
  revaliderPage("/espace-entreprise/candidatures");
  return {};
}

/**
 * L'entreprise ouvre un dossier depuis sa boîte : il est lu et passe « en
 * examen » s'il venait d'arriver. Appelé au clic, avant l'ouverture du PDF,
 * pour ne pas dépendre de ce que le navigateur envoie. La vue admin ne
 * change jamais l'avancement d'un dossier.
 */
export async function marquerOuverte(id: string): Promise<void> {
  if (!UUID.test(id)) return;
  const fiche = await ficheGeree();
  if (!fiche || fiche.vueAdmin) return;
  const maintenant = new Date().toISOString();
  const depuis = (await accesDepuis(fiche.id)) ?? "1970-01-01";
  await table("candidatures").update({ lu_le: maintenant }).eq("id", id).eq("company_id", fiche.id).gte("cree_le", depuis).is("lu_le", null);
  await table("candidatures").update({ etape: "examen", maj_le: maintenant }).eq("id", id).eq("company_id", fiche.id).gte("cree_le", depuis).eq("etape", "recue");
  revaliderPage("/espace-entreprise", "layout");
}

/** Admin : ouvrir ou fermer la réception des candidatures pour une fiche (pilotes). */
export async function basculerReception(companyId: string, ouvrir: boolean): Promise<{ error?: string }> {
  if (!UUID.test(companyId) || !(await adminConfirme())) return { error: "Accès refusé." };
  // Un Pro Max payé se gère par son abonnement, jamais d'ici : ouvrir ne le
  // transforme pas en pilote, fermer ne le coupe pas.
  const { data: ligne } = await table("candidatures_ouvertes").select("origine").eq("company_id", companyId).maybeSingle();
  if (ligne?.origine === "abonnement") return { error: "Pro Max payé : il se gère par l'abonnement de l'entreprise." };
  const { error } = ouvrir
    ? (ligne ? { error: null } : await table("candidatures_ouvertes").insert({ company_id: companyId, origine: "pilote" }))
    : await table("candidatures_ouvertes").delete().eq("company_id", companyId).eq("origine", "pilote");
  if (error && error.code !== "23505") return { error: error.message };
  revaliderPage(`/admin/company/${companyId}`);
  revaliderPage("/admin/pro-max");
  // Le bouton « Postuler » des offres change de destination : fiche, pages
  // d'offres et cache des offres suivent tout de suite.
  revalidateTag("companies", {});
  revaliderPage("/entreprise/[slug]", "page");
  revaliderPage("/emploi/offre/[cle]", "page");
  return {};
}

export type StatsProMax = {
  candidatures: number; semaine: number; parEtape: Partial<Record<Etape, number>>;
  fichiers: number; octets: number; lettres: number; plusAncienne: string | null;
  orphelins: number; sansFichier: number; lectures: number;
  pilotes: { id: string; name: string; slug: string | null; is_subscribed: boolean | null; depuis: string; origine: "pilote" | "abonnement"; total: number; nouvelles: number; derniere: string | null; gestionnaires: number; offres: number }[];
};

/** Admin : les chiffres Pro Max (pilotes, candidatures, CV stockés). Jamais le contenu d'un CV. */
export async function statsProMax(): Promise<StatsProMax | null> {
  if (!(await adminConfirme())) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (createAdminClient().rpc as any)("stats_pro_max");
  if (error || !data) return null;
  const n = (v: unknown) => Number(v ?? 0);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d = data as any;
  return {
    candidatures: n(d.candidatures), semaine: n(d.semaine),
    parEtape: Object.fromEntries(Object.entries(d.parEtape ?? {}).map(([k, v]) => [k, n(v)])),
    fichiers: n(d.fichiers), octets: n(d.octets), lettres: n(d.lettres), plusAncienne: d.plusAncienne ?? null,
    orphelins: n(d.orphelins), sansFichier: n(d.sansFichier), lectures: n(d.lectures),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    pilotes: ((d.pilotes ?? []) as any[]).map(p => ({ ...p, total: n(p.total), nouvelles: n(p.nouvelles), gestionnaires: n(p.gestionnaires), offres: n(p.offres) })),
  };
}

/** Admin : chercher une fiche à ouvrir comme pilote. */
export async function chercherFichePilote(q: string): Promise<{ id: string; name: string; city: string | null; is_subscribed: boolean | null }[]> {
  if (!(await adminConfirme())) return [];
  const terme = String(q ?? "").replace(/[%_,()*\\]/g, " ").trim().slice(0, 60);
  if (terme.length < 2) return [];
  const { data } = await createAdminClient().from("companies").select("id, name, city, is_subscribed").ilike("name", `%${terme}%`).order("name").limit(8);
  return (data ?? []) as { id: string; name: string; city: string | null; is_subscribed: boolean | null }[];
}
