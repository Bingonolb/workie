"use server";

import { createHash, randomInt } from "crypto";
import { cookies, headers } from "next/headers";
import { getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailValide } from "@/lib/domaineEntreprise";
import { echapperIlike, ipVisiteur, limiteDepassee, motDePasseDuCompte } from "@/lib/compteEntreprise";
import { sendCodeRevendication } from "@/lib/email";
import { getSecteursEnLigne } from "@/lib/secteursEnLigne";
import { cantonValide, EMPLOYEE_RANGES, LANGUES_SAISIE, SECTORS } from "@/lib/types";
import { domaineOfficiel } from "@/lib/domaineEntreprise";
import { normaliserIde } from "@/lib/numeroIde";
import { creationOuverte } from "@/lib/ouverture";
import type { EtatRevendication } from "@/lib/actions/revendication";
import { categorieEnAttente } from "@/lib/categorieAttente";
import { langueRequete, tRequete } from "@/i18n/requete";

/**
 * Créer la fiche d'une entreprise absente de Workie.
 *
 * Même chemin que la revendication (compte, code à 6 chiffres, validation,
 * paiement), avec une différence de fond : rien n'entre dans l'annuaire avant
 * le paiement. La fiche proposée est gardée avec la demande (colonne
 * `fiche`) ; Luc la relit et l'accepte ; le webhook Stripe la crée au
 * paiement (lib/creationFiche). Une fiche à moitié validée ne peut donc jamais
 * apparaître sur le site.
 *
 * La validation est toujours manuelle : il n'existe pas de « domaine
 * officiel » à comparer pour une entreprise que l'on ne connaît pas encore.
 */

export type FicheProposee = {
  name: string; sector: string; city: string; canton: string;
  website_url: string; description: string; employee_range: string | null; langues: string[];
  /** Numéro IDE (CHE-123.456.789), vérifié par sa clé de contrôle. */
  ide?: string | null;
};

/** Fiche existante proche. `enLigne` faux : sa catégorie n'est pas encore publiée. */
export type FicheProche = { name: string; slug: string; city: string; enLigne: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COOKIE = "workie_creation";
const DUREE_CODE_MIN = 30;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const table = () => (createAdminClient().from("revendications" as any) as any);

const sel = () => process.env.EMPREINTE_SEL ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const hacher = (code: string, id: string) => createHash("sha256").update(`${sel()}|${id}|${code}`).digest("hex");
const empreinteIp = (ip: string) => createHash("sha256").update(`${sel()}|ip|${ip}`).digest("hex").slice(0, 32);
const masquer = (email: string) => { const [u, d] = email.split("@"); return `${u.slice(0, 2)}${"•".repeat(Math.max(1, u.length - 2))}@${d}`; };
/** « Café Müller SA » et « cafe muller » se comparent pareil. */
const normaliser = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/\b(sa|ag|sarl|sàrl|gmbh|ltd|inc)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();

type Ligne = { id: string; statut: string; email_pro: string; fiche: FicheProposee | null };

function etatDe(r: Ligne | null): EtatRevendication {
  if (r?.statut === "code_envoye") return { etape: "code", id: r.id, email: masquer(r.email_pro) };
  if (r?.statut === "en_attente") return { etape: "en_attente", email: masquer(r.email_pro) };
  if (r?.statut === "verifiee") return { etape: "paiement", id: r.id };
  if (r?.statut === "refusee") return { etape: "refusee" };
  return { etape: "formulaire", domaine: null };
}

/** Où en est la personne : sa dernière demande de création encore ouverte. */
export async function etatCreation(demandeId?: string): Promise<EtatRevendication & { nom?: string }> {
  if (!creationOuverte) return { etape: "formulaire", domaine: null };
  const user = await getUser();
  // Lien reçu par e-mail : voir etatRevendication.
  if (demandeId && UUID.test(demandeId)) {
    const { data } = await table().select("id, statut, email_pro, fiche, user_id").eq("id", demandeId).is("company_id", null).maybeSingle();
    const d = data as (Ligne & { user_id: string }) | null;
    if (d && ["code_envoye", "en_attente", "verifiee"].includes(d.statut) && d.user_id !== user?.id) {
      return { etape: "connexion", email: masquer(d.email_pro), autreCompte: !!user, nom: d.fiche?.name };
    }
  }
  let r: Ligne | null = null;
  if (user) {
    const { data } = await table().select("id, statut, email_pro, fiche").eq("user_id", user.id).is("company_id", null)
      .neq("statut", "annulee").order("cree_le", { ascending: false }).limit(1).maybeSingle();
    r = data as Ligne | null;
  } else {
    const id = (await cookies()).get(COOKIE)?.value;
    if (id && UUID.test(id)) {
      const { data } = await table().select("id, statut, email_pro, fiche").eq("id", id).is("company_id", null).maybeSingle();
      r = (data as Ligne | null)?.statut === "code_envoye" ? (data as Ligne) : null;
    }
  }
  const etat = etatDe(r);
  const avecAttente = etat.etape === "paiement" || etat.etape === "en_attente" ? { ...etat, attente: await categorieEnAttente(r?.fiche?.sector) } : etat;
  return { ...avecAttente, nom: r?.fiche?.name };
}

/**
 * Des fiches existantes proches : même nom, ou même site. Mieux vaut
 * revendiquer que créer un doublon. Toutes les catégories comptent, publiées
 * ou non : une entreprise Tech déjà en base ne doit pas renaître en double.
 */
export async function fichesProches(nom: string, site = "", ide = ""): Promise<FicheProche[]> {
  const n = normaliser(String(nom ?? "").slice(0, 120));
  const domaine = domaineOfficiel(String(site ?? "").slice(0, 300));
  const numero = normaliserIde(String(ide ?? "").slice(0, 40));
  if (n.length < 3 && !domaine && !numero) return [];
  // Appelable depuis le navigateur : débit limité, pour qu'on ne parcoure pas
  // l'annuaire par ce chemin.
  if (await limiteDepassee([[`proches:${empreinteIp(ipVisiteur(await headers()))}`, 300]])) return [];
  // Le mot le plus long trouve mieux que le premier (« Le Café X » cherchait « le »).
  const mot = n.split(" ").sort((a, b) => b.length - a.length)[0] ?? "";
  const admin = createAdminClient();
  const [enLigne, parNom, parSite, parIde] = await Promise.all([
    getSecteursEnLigne(),
    mot.length >= 3
      ? admin.from("companies").select("name, slug, city, sector, website_url").eq("masquee" as never, false as never).ilike("name", `%${echapperIlike(mot)}%`).limit(40)
      : Promise.resolve({ data: [] }),
    domaine
      ? admin.from("companies").select("name, slug, city, sector, website_url").eq("masquee" as never, false as never).ilike("website_url", `%${echapperIlike(domaine)}%`).limit(20)
      : Promise.resolve({ data: [] }),
    numero
      ? admin.from("companies").select("name, slug, city, sector").eq("masquee" as never, false as never).eq("zefix_uid", numero).limit(1)
      : Promise.resolve({ data: [] }),
  ]);
  const vus = new Set<string>();
  const proches: FicheProche[] = [];
  const ajouter = (c: { name: string; slug: string | null; city: string; sector: string }) => {
    if (!c.slug || vus.has(c.slug)) return;
    vus.add(c.slug);
    proches.push({ name: c.name, slug: c.slug, city: c.city, enLigne: enLigne.includes(c.sector) });
  };
  for (const c of (parIde.data ?? []) as { name: string; slug: string | null; city: string; sector: string }[]) ajouter(c);
  for (const c of (parSite.data ?? []) as { name: string; slug: string | null; city: string; sector: string; website_url: string | null }[]) {
    if (domaine && domaineOfficiel(c.website_url) === domaine) ajouter(c);
  }
  for (const c of (parNom.data ?? []) as { name: string; slug: string | null; city: string; sector: string }[]) {
    const m = normaliser(c.name);
    if (n.length >= 3 && m && (m.includes(n) || n.includes(m))) ajouter(c);
  }
  return proches.slice(0, 5);
}

export async function demarrerCreation(formData: FormData): Promise<{ error?: string; compteExistant?: boolean; doublons?: FicheProche[]; ideIdentique?: boolean; etat?: EtatRevendication }> {
  try {
    if (!creationOuverte) return { error: (await tRequete())("creation.eFermee") };
    const user = await getUser();
    const t = (k: string, max: number) => String(formData.get(k) ?? "").trim().slice(0, max);

    // ── La fiche proposée ──
    let site = t("website_url", 300);
    if (site && !/^https?:\/\//i.test(site)) site = `https://${site}`;
    try { if (site) new URL(site); } catch { return { error: (await tRequete())("creation.eSite") }; }
    const taille = t("employee_range", 20);
    const fiche: FicheProposee = {
      name: t("name", 120), sector: t("sector", 80), city: t("city", 80),
      canton: t("canton", 3).toUpperCase(), website_url: site, description: t("description", 3000),
      employee_range: (EMPLOYEE_RANGES as readonly string[]).includes(taille) ? taille : null,
      langues: t("langues", 40).split(",").map(l => l.trim().toUpperCase()).filter(l => LANGUES_SAISIE.some(x => x.code === l)),
      ide: normaliserIde(t("ide", 40)),
    };
    if (fiche.name.length < 2) return { error: (await tRequete())("creation.eNom") };
    // Toutes les catégories : une catégorie pas encore publiée sur le site
    // accepte les demandes, le paiement attend son ouverture (lancerAbonnement).
    if (!(SECTORS as readonly string[]).includes(fiche.sector)) return { error: (await tRequete())("creation.eSecteur") };
    if (!fiche.ide) return { error: (await tRequete())("creation.eIde") };
    if (!fiche.city) return { error: (await tRequete())("creation.eVille") };
    if (!cantonValide(fiche.canton) || fiche.canton === "CH") return { error: (await tRequete())("creation.eCanton") };
    if (!fiche.website_url) return { error: (await tRequete())("creation.eSiteManquant") };
    if (fiche.description.length < 80) return { error: (await tRequete())("creation.eDescription") };

    // Doublon probable : on le dit avant de créer quoi que ce soit, sauf si la
    // personne a confirmé qu'il s'agit bien d'une autre entreprise.
    // Même numéro IDE : c'est la même entreprise, sans discussion possible.
    const { data: memeIde } = await createAdminClient().from("companies").select("name, slug, city, sector, masquee").eq("zefix_uid" as never, fiche.ide as never).limit(1);
    if (memeIde?.length) {
      const m = memeIde[0] as unknown as { name: string; slug: string | null; city: string; sector: string; masquee: boolean | null };
      // Fiche masquée ou sans adresse : rien à montrer ni à revendiquer en
      // ligne, l'équipe reprend la main.
      if (m.masquee || !m.slug) return { error: (await tRequete())("creation.eIdeConnu") };
      const enLigne = await getSecteursEnLigne();
      return { doublons: [{ name: m.name, slug: m.slug, city: m.city, enLigne: enLigne.includes(m.sector) }], ideIdentique: true };
    }
    if (formData.get("confirme_nouvelle") !== "1") {
      const proches = await fichesProches(fiche.name, fiche.website_url);
      if (proches.length) return { doublons: proches };
    }

    // ── La personne ──
    const prenom = t("prenom", 80), nom = t("nom", 80), fonction = t("fonction", 120), telephone = t("telephone", 30);
    const email = t("email", 254).toLowerCase();
    const motDePasse = String(formData.get("mot_de_passe") ?? "");
    if (!prenom || !nom || !fonction) return { error: (await tRequete())("creation.eIdentite") };
    if (!(/^\+?[0-9 ()./-]{9,20}$/.test(telephone) && telephone.replace(/\D/g, "").length >= 9)) return { error: (await tRequete())("revend.eTelephone") };
    if (!emailValide(email)) return { error: (await tRequete())("creation.eEmail") };
    if (!user && motDePasse.length < 8) return { error: (await tRequete())("creation.eMdp") };
    if (!user && motDePasse !== String(formData.get("mot_de_passe_confirmation") ?? "")) return { error: (await tRequete())("mdpChamp.different") };

    // Limites sur 24 heures, partagées avec la revendication, comptées en base
    // de façon atomique (les tentatives refusées comptent aussi).
    const ip = empreinteIp(ipVisiteur(await headers()));
    if (await limiteDepassee([[`ip:${ip}`, 10], [`email:${empreinteIp(email)}`, 5], ...(user ? [[`compte:${user.id}`, 5] as [string, number]] : [])])) {
      return { error: (await tRequete())("creation.eTrop") };
    }

    const admin = createAdminClient();
    if (user) {
      const { data: p } = await admin.from("profiles").select("claimed_company_id").eq("id", user.id).maybeSingle();
      if (p?.claimed_company_id) {
        const { data: autre } = await admin.from("companies").select("name, is_subscribed").eq("id", p.claimed_company_id).maybeSingle();
        if (autre?.is_subscribed) return { error: (await tRequete())("creation.eAutre", { nom: autre.name }) };
      }
    }

    let userId = user?.id ?? null;
    let compteCree = false;
    if (!userId) {
      const { data: p } = await admin.from("profiles").select("id").ilike("email", echapperIlike(email)).maybeSingle();
      if (p?.id) {
        const { data: u } = await admin.auth.admin.getUserById(p.id);
        // Repris seulement par la même personne (même mot de passe) : jamais
        // un nouveau mot de passe posé avant la preuve de l'adresse.
        if (u?.user?.email_confirmed_at || !u?.user?.user_metadata?.compte_entreprise) {
          return { error: (await tRequete())("creation.eCompte"), compteExistant: true };
        }
        const memePersonne = await motDePasseDuCompte(email, motDePasse);
        if (memePersonne === "indisponible") return { error: (await tRequete())("creation.eGenerique") };
        if (memePersonne === "non") return { error: (await tRequete())("creation.eCompte"), compteExistant: true };
        userId = p.id;
      } else {
        const username = `${prenom}${nom}`.normalize("NFD").replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 24) || "entreprise";
        const { data: cree, error } = await admin.auth.admin.createUser({
          email, password: motDePasse, email_confirm: false,
          user_metadata: { full_name: `${prenom} ${nom}`, first_name: prenom, last_name: nom, username, compte_entreprise: true, langue: await langueRequete() },
        });
        if (error || !cree?.user) {
          if ((error?.message ?? "").toLowerCase().includes("password")) return { error: (await tRequete())("creation.eFaible") };
          return { error: (await tRequete())("creation.eCreation") };
        }
        userId = cree.user.id;
      }
      compteCree = true;
    }

    // Une seule création en cours par compte. Une demande déjà en relecture
    // ou acceptée n'est jamais annulée en douce : un paiement ouvert dans un
    // autre onglet arriverait sinon sur une demande morte. On la rouvre.
    const { data: ouverte } = await table().select("id, statut, email_pro").eq("user_id", userId).is("company_id", null)
      .in("statut", ["en_attente", "verifiee"]).order("cree_le", { ascending: false }).limit(1).maybeSingle();
    if (ouverte) return { etat: etatDe(ouverte as Ligne) };
    await table().update({ statut: "annulee" }).eq("user_id", userId).is("company_id", null).eq("statut", "code_envoye");

    const { data: rev, error } = await table().insert({
      company_id: null, fiche, user_id: userId, prenom, nom, fonction, telephone, email_pro: email,
      methode: "manuel", statut: "code_envoye", empreinte_ip: ip, compte_cree: compteCree, langue: await langueRequete(),
    }).select("id").single();
    if (error || !rev) return { error: (await tRequete())("creation.eEnregistrement") };

    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const { error: eCode } = await table().update({
      code_hash: hacher(code, rev.id), code_expire: new Date(Date.now() + DUREE_CODE_MIN * 60_000).toISOString(), essais: 0,
    }).eq("id", rev.id);
    if (eCode) return { error: (await tRequete())("creation.eEnregistrement") };
    if (!(await sendCodeRevendication(email, prenom, fiche.name, code, await langueRequete(), true))) {
      return { error: (await tRequete())("creation.eCourriel") };
    }
    // Sans session : la vérification du code reconnaît la demande par ce cookie
    // (même nom que la revendication, lu par verifierCodeRevendication).
    if (!user) (await cookies()).set("workie_revendication", rev.id, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 2 * 3600 });
    if (!user) (await cookies()).set(COOKIE, rev.id, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 2 * 3600 });
    return { etat: { etape: "code", id: rev.id, email: masquer(email) } };
  } catch {
    return { error: (await tRequete())("creation.eGenerique") };
  }
}
