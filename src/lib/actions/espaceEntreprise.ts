"use server";

import { alignerProMax } from "@/lib/proMax";
import { revaliderPage } from "@/lib/revaliderPage";
import { SITE_URL } from "@/lib/siteUrl";
import Stripe from "stripe";
import { revalidateTag } from "next/cache";
import { cookies } from "next/headers";
import { getUser } from "@/lib/supabase/server";
import { estAdminConfirme } from "@/lib/adminConfirme";
import { createAdminClient } from "@/lib/supabase/admin";
import { LANGUES_SAISIE, EMPLOYEE_RANGES, cantonValide, CANTON_TOUTE_LA_SUISSE } from "@/lib/types";
import { getSecteursEnLigne } from "@/lib/secteursEnLigne";
import { banniereCadree, televerserCouverture } from "@/lib/televersement";
import { tRequete } from "@/i18n/requete";
import { CONTRATS, MODES, NIVEAUX, TAUX } from "@/lib/offres";
import { LARGEURS_VARIANTES, cheminVariante } from "@/lib/coverUrl";

/**
 * Espace entreprise. Chaque action relit en base, côté serveur, le lien entre
 * le compte et l'entreprise ET l'abonnement actif : rien ne vient du
 * navigateur. Une entreprise ne touche qu'à sa fiche, et seulement aux champs
 * listés ici ; le nom, le secteur et le lieu restent à l'administration.
 * Chaque modification est inscrite au journal (déclencheur en base).
 */

export type FicheGeree = {
  id: string; slug: string; name: string; sector: string; city: string; canton: string | null;
  subsector: string | null; description: string | null; website_url: string | null; cover_url: string | null; cover_color: string | null;
  logo_url: string | null; langues: string[] | null; employee_range: string | null;
  subscription_ends_at: string | null; subscription_cancel_at_period_end: boolean | null;
  stripe_customer_id: string | null;
  /** Fiche retirée du public par l'entreprise. */
  masquee: boolean | null;
};

const COLONNES = "id, slug, name, sector, subsector, city, canton, description, website_url, cover_url, cover_color, logo_url, langues, employee_range, is_subscribed, subscription_ends_at, subscription_cancel_at_period_end, stripe_customer_id, masquee";

const COOKIE_VUE_ADMIN = "workie_vue_entreprise";


/**
 * L'entreprise gérée par la personne connectée, si son abonnement est actif.
 *
 * Vue admin : l'administrateur (rôle + code à 6 chiffres, revérifiés à chaque
 * requête) peut ouvrir l'espace de n'importe quelle fiche, abonnée ou non,
 * pour voir exactement ce que voit l'entreprise. Le cookie ne fait que
 * désigner la fiche ; il n'accorde rien à qui n'est pas admin.
 */
export async function ficheGeree(): Promise<(FicheGeree & { vueAdmin?: boolean }) | null> {
  const user = await getUser();
  if (!user) return null;
  const admin = createAdminClient();

  const vue = (await cookies()).get(COOKIE_VUE_ADMIN)?.value;
  if (vue && /^[0-9a-f-]{36}$/i.test(vue) && await estAdminConfirme(user.id)) {
    const { data } = await admin.from("companies").select(COLONNES).eq("id", vue).maybeSingle();
    if (data) return { ...(data as unknown as FicheGeree), vueAdmin: true };
  }

  const { data: p } = await admin.from("profiles").select("claimed_company_id").eq("id", user.id).maybeSingle();
  if (!p?.claimed_company_id) return null;
  const { data } = await admin.from("companies").select(COLONNES).eq("id", p.claimed_company_id).maybeSingle();
  const c = data as (FicheGeree & { is_subscribed: boolean | null }) | null;
  if (!c?.is_subscribed) return null;
  // L'accès tient à une demande active pour ce compte et cette fiche :
  // l'administration qui l'annule coupe l'accès tout de suite (une RH qui
  // quitte l'entreprise ne garde pas les candidatures).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: rev } = await (admin.from("revendications" as any) as any).select("id").eq("user_id", user.id).eq("company_id", c.id).eq("statut", "active").limit(1).maybeSingle();
  if (!rev) return null;
  return c;
}

/** Admin : ouvrir l'espace entreprise d'une fiche, tel que l'entreprise le voit. */
export async function entrerVueEntreprise(companyId: string): Promise<{ error?: string; code?: "aal" }> {
  const user = await getUser();
  if (!user || !/^[0-9a-f-]{36}$/i.test(companyId)) return { error: (await tRequete())("offresForm.eAcces") };
  if (!(await estAdminConfirme(user.id))) {
    // Admin sans le code à 6 chiffres dans cette session : on l'y envoie.
    const { data } = await createAdminClient().from("profiles").select("role").eq("id", user.id).maybeSingle();
    return data?.role === "admin" ? { error: (await tRequete())("offresForm.eCode"), code: "aal" } : { error: (await tRequete())("offresForm.eAcces") };
  }
  (await cookies()).set(COOKIE_VUE_ADMIN, companyId, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 4 * 3600 });
  return {};
}

export async function quitterVueEntreprise(): Promise<void> {
  (await cookies()).delete(COOKIE_VUE_ADMIN);
}
export type Stats = {
  du: string; au: string;
  visites: number; visites_avant: number; favoris_total: number; favoris_nouveaux: number;
  /** Clics sur « Postuler » des offres publiées sur Workie (tous visiteurs). */
  postuler: number;
  /** Clics vers le site de l'entreprise (comptes connectés, une fois par personne). */
  clics_offres: number;
  /** Partages aboutis (hors l'entreprise elle-même et l'administration). */
  partages: number;
  par_jour: { jour: string; visites: number; postuler: number; site: number; favoris: number; partages: number }[];
  cantons: { canton: string; n: number }[]; non_localisees: number;
  offres: { id: string; titre: string; clics: number }[];
  rang_secteur: number; total_secteur: number;
};

export async function statsFiche(jours: 7 | 30 | 90 = 30): Promise<Stats | null> {
  const c = await ficheGeree();
  if (!c) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (createAdminClient() as any).rpc("stats_entreprise", { p_company: c.id, p_jours: jours });
  if (!data) return null;
  const s = data as Stats;
  return { ...s, par_jour: s.par_jour ?? [], cantons: s.cantons ?? [], offres: s.offres ?? [], non_localisees: Number(s.non_localisees ?? 0), postuler: Number(s.postuler ?? 0), partages: Number(s.partages ?? 0) };
}

export async function modifierFiche(formData: FormData): Promise<{ error?: string; avertissement?: string }> {
  try {
    const c = await ficheGeree();
    if (!c) return { error: (await tRequete())("offresForm.eSansEntreprise") };
    const admin = createAdminClient();

    let site = String(formData.get("website_url") || "").trim() || null;
    if (site && !/^https?:\/\//i.test(site)) site = `https://${site}`;
    if (site) { try { new URL(site); } catch { return { error: (await tRequete())("offresForm.eLienCarriere") }; } }

    const t = await tRequete();
    // L'identité de la fiche, comme dans l'administration : nom, catégorie,
    // sous-catégorie, lieu. La catégorie se choisit parmi celles en ligne,
    // sans quoi la fiche disparaîtrait du site.
    const nom = String(formData.get("name") ?? "").replace(/\s+/g, " ").trim();
    if (nom.length < 2 || nom.length > 80) return { error: t("ficheForm.eNom") };
    const secteur = String(formData.get("sector") ?? "");
    if (secteur !== c.sector && !(await getSecteursEnLigne()).includes(secteur)) return { error: t("ficheForm.eCategorie") };
    const sousSecteur = String(formData.get("subsector") ?? "").replace(/\s+/g, " ").trim() || null;
    if (sousSecteur && sousSecteur.length > 40) return { error: t("ficheForm.eSousCategorie") };
    const canton = String(formData.get("canton") ?? "");
    if (!cantonValide(canton)) return { error: t("ficheForm.eCanton") };
    // « Présente dans toute la Suisse » : Multi-sites et CH, jamais une
    // variante ressaisie (même règle que l'administration).
    const ville = canton === CANTON_TOUTE_LA_SUISSE.code
      ? CANTON_TOUTE_LA_SUISSE.nom
      : String(formData.get("city") ?? "").replace(/\s+/g, " ").trim();
    if (!ville || ville.length > 60) return { error: t("ficheForm.eVille") };

    const taille = String(formData.get("employee_range") || "");
    const champs: Record<string, unknown> = {
      name: nom, sector: secteur, subsector: sousSecteur, city: ville, canton,
      description: String(formData.get("description") || "").trim().slice(0, 3000) || null,
      website_url: site,
      langues: String(formData.get("langues") || "").split(",").map(l => l.trim().toUpperCase())
        .filter(l => LANGUES_SAISIE.some(x => x.code === l)),
      employee_range: (EMPLOYEE_RANGES as readonly string[]).includes(taille) ? taille : c.employee_range,
    };

    const depot = await televerserCouverture(admin, c.id, formData.get("cover_file"));
    const coverActuel = String(formData.get("cover_url") || "") || null;
    // On n'accepte qu'une bannière déjà à nous ou tout juste déposée.
    const nu = (u: string | null) => (u ?? "").split("#")[0].split("?")[0];
    const coverSur = !coverActuel ? null : nu(coverActuel) === nu(c.cover_url) ? coverActuel : c.cover_url;
    champs.cover_url = banniereCadree(depot.url ?? coverSur, formData);

    const logo = await televerserCouverture(admin, c.id, formData.get("logo_file"), "logos");
    const logoGarde = String(formData.get("logo_url") || "");
    champs.logo_url = logo.url ?? (logoGarde && logoGarde === c.logo_url ? logoGarde : null);

    const { error } = await admin.from("companies").update(champs as never).eq("id", c.id);
    if (error) return { error: (await tRequete())("offresForm.eEnregistrement") };
    // Sous-catégorie changée : sa traduction ne correspond plus. Elle est
    // retirée, la version allemande affiche alors la nouvelle en attendant.
    if ((sousSecteur ?? null) !== (c.subsector ?? null)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (admin as any).from("entreprises_traductions").update({ subsector: null }).eq("company_id", c.id);
    }

    revaliderPage("/entreprise/[slug]", "page");
    revaliderPage("/espace-entreprise");
    revalidateTag("companies", {});
    const avertissement = depot.avertissement ?? logo.avertissement;
    return avertissement ? { avertissement } : {};
  } catch {
    return { error: (await tRequete())("offresForm.eGenerique") };
  }
}

/** Portail Stripe : factures, carte, changement de formule, résiliation. */
export async function ouvrirPortailAbonnement(): Promise<{ error?: string; url?: string }> {
  try {
    const c = await ficheGeree();
    if (!c?.stripe_customer_id) return { error: (await tRequete())("offresForm.eAbo") };
    if (!process.env.STRIPE_SECRET_KEY) return { error: (await tRequete())("offresForm.ePortailIndispo") };
    const base = SITE_URL;
    const s = await new Stripe(process.env.STRIPE_SECRET_KEY).billingPortal.sessions.create({
      customer: c.stripe_customer_id,
      return_url: `${base}/espace-entreprise/abonnement`,
    });
    return { url: s.url };
  } catch {
    return { error: (await tRequete())("offresForm.ePortail") };
  }
}

// ── Offres d'emploi ─────────────────────────────────────────────────────────


export type Offre = {
  id: string; title: string; location: string | null; contract_type: string | null; work_mode: string | null;
  experience_level: string | null; apply_url: string | null; description: string | null;
  missions: string | null; requirements: string | null; avantages: string | null;
  taux_min: number | null; taux_max: number | null; entree: string | null; langues: string[] | null;
  is_active: boolean | null; created_at: string; expires_at: string | null;
};

const COLONNES_OFFRE = "id, title, location, contract_type, work_mode, experience_level, apply_url, description, missions, requirements, avantages, taux_min, taux_max, entree, langues, is_active, created_at, expires_at";

export async function listerOffres(): Promise<Offre[]> {
  const c = await ficheGeree();
  if (!c) return [];
  const { data } = await createAdminClient().from("job_offers").select(COLONNES_OFFRE)
    .eq("company_id", c.id).order("created_at", { ascending: false });
  return (data ?? []) as Offre[];
}

function rafraichirFiche() {
  revaliderPage("/entreprise/[slug]", "page");
  revaliderPage("/espace-entreprise/offres");
  revalidateTag("companies", {});
}

/** Crée ou modifie une offre de l'entreprise gérée. */
export async function enregistrerOffre(formData: FormData): Promise<{ error?: string }> {
  try {
    const c = await ficheGeree();
    if (!c) return { error: (await tRequete())("offresForm.eAcces") };
    const id = String(formData.get("id") || "");
    const titre = String(formData.get("title") || "").trim().slice(0, 120);
    let lien = String(formData.get("apply_url") || "").trim();
    if (!titre) return { error: (await tRequete())("offresForm.eIntitule") };
    if (!lien) return { error: (await tRequete())("offresForm.eLien") };
    if (!/^https?:\/\//i.test(lien)) lien = `https://${lien}`;
    try { new URL(lien); } catch { return { error: (await tRequete())("offresForm.eLienInvalide") }; }
    const choix = <T extends readonly string[]>(v: FormDataEntryValue | null, liste: T) =>
      (liste as readonly string[]).includes(String(v)) ? String(v) : null;
    const jours = Math.min(120, Math.max(7, Number(formData.get("duree")) || 60));
    const texte = (nom: string) => String(formData.get(nom) || "").trim().slice(0, 4000) || null;
    const missions = texte("missions"), profil = texte("requirements"), avantages = texte("avantages");
    if (!missions) return { error: (await tRequete())("offresForm.eMissions") };
    if (!profil) return { error: (await tRequete())("offresForm.eProfil") };
    if (!avantages) return { error: (await tRequete())("offresForm.eOffrons") };
    const tauxMin = Number(formData.get("taux_min")), tauxMax = Number(formData.get("taux_max"));
    if (!TAUX.includes(tauxMin as never) || !TAUX.includes(tauxMax as never)) return { error: (await tRequete())("offresForm.eTaux") };
    if (tauxMin > tauxMax) return { error: (await tRequete())("offresForm.eTauxOrdre") };
    const entree = String(formData.get("entree") || "").trim().slice(0, 40) || null;
    const langues = String(formData.get("langues") || "").split(",").filter(l => ["FR", "DE", "EN", "IT"].includes(l));

    const champs = {
      title: titre,
      location: String(formData.get("location") || "").trim().slice(0, 80) || c.city,
      contract_type: choix(formData.get("contract_type"), CONTRATS),
      work_mode: choix(formData.get("work_mode"), MODES),
      experience_level: choix(formData.get("experience_level"), NIVEAUX),
      apply_url: lien,
      description: String(formData.get("description") || "").trim().slice(0, 1000) || null,
      missions, requirements: profil, avantages,
      taux_min: tauxMin, taux_max: tauxMax, entree, langues: langues.length ? langues : null,
      expires_at: new Date(Date.now() + jours * 86400_000).toISOString(),
      is_active: true,
    };
    const admin = createAdminClient();
    if (id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: (await tRequete())("offresForm.eOffre") };
      const { error } = await admin.from("job_offers").update(champs).eq("id", id).eq("company_id", c.id);
      if (error) return { error: (await tRequete())("offresForm.eEnregistrement") };
    } else {
      const { count } = await admin.from("job_offers").select("id", { count: "exact", head: true }).eq("company_id", c.id).eq("is_active", true);
      if ((count ?? 0) >= 50) return { error: (await tRequete())("offresForm.eMax") };
      const { error } = await admin.from("job_offers").insert({ ...champs, company_id: c.id });
      if (error) return { error: (await tRequete())("offresForm.eEnregistrement") };
    }
    rafraichirFiche();
    return {};
  } catch {
    return { error: (await tRequete())("offresForm.eGenerique") };
  }
}

export async function retirerOffre(id: string): Promise<{ error?: string }> {
  const c = await ficheGeree();
  if (!c || !/^[0-9a-f-]{36}$/i.test(id)) return { error: (await tRequete())("offresForm.eAcces") };
  const { error } = await createAdminClient().from("job_offers").delete().eq("id", id).eq("company_id", c.id);
  if (error) return { error: (await tRequete())("offresForm.eSuppression") };
  rafraichirFiche();
  return {};
}

/**
 * Relit l'abonnement chez Stripe et met la fiche à jour : résiliation
 * programmée, date de fin, fin effective. Appelée à l'ouverture de la page
 * Abonnement (où l'on revient du portail Stripe), pour que l'écran dise la
 * vérité même si l'avis de Stripe tarde ou n'arrive pas.
 */
export async function synchroniserAbonnement(companyId: string): Promise<void> {
  try {
    if (!process.env.STRIPE_SECRET_KEY || !/^[0-9a-f-]{36}$/i.test(companyId)) return;
    const admin = createAdminClient();
    const { data } = await admin.from("companies").select("stripe_subscription_id").eq("id", companyId).maybeSingle();
    const subId = (data as { stripe_subscription_id?: string | null } | null)?.stripe_subscription_id;
    if (!subId) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sub = await new Stripe(process.env.STRIPE_SECRET_KEY).subscriptions.retrieve(subId) as any;
    const active = sub.status === "active" || sub.status === "trialing" || sub.status === "past_due";
    const periodEnd: number = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end ?? 0;
    await admin.from("companies").update({
      is_subscribed: active,
      ...(active ? {} : { is_verified: false }),
      subscription_ends_at: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
      subscription_cancel_at_period_end: sub.cancel_at_period_end ?? false,
    }).eq("id", companyId);
    // Pro Max suit aussi l'abonnement lu chez Stripe : un avis perdu se rattrape ici.
    await alignerProMax(companyId, sub);
  } catch { /* l'avis de Stripe reste le second chemin */ }
}

// ── En coulisses : les photos des locaux ────────────────────────────────────
//
// Huit photos au plus, envoyées une à une (chaque envoi prépare dix tailles
// dans le stockage ; plusieurs à la fois ont déjà saturé la base). La table
// n'accorde aucun droit au navigateur : tout passe par ces actions, qui
// relisent la fiche gérée et l'abonnement à chaque appel.

export type PhotoCoulisses = { id: string; url: string; legende: string | null; position: number };
// Fichier d'actions : seules des fonctions asynchrones peuvent en sortir.
const MAX_PHOTOS_COULISSES = 8;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const tablePhotos = () => (createAdminClient() as any).from("company_photos");

/**
 * Retirer la fiche du public, ou l'y remettre. Pensé pour les cabinets qui
 * n'ont pas d'offre en cours : la fiche disparaît de partout (Explorer, Swipe,
 * recherche, classement, sa propre adresse), l'espace et la régie restent.
 */
export async function changerVisibilite(visible: boolean): Promise<{ error?: string }> {
  const t = await tRequete();
  // Valeur venue du navigateur : seul un vrai booléen est accepté (« false »
  // en texte aurait masqué la fiche).
  if (typeof visible !== "boolean") return { error: t("offresForm.eAcces") };
  const c = await ficheGeree();
  if (!c) return { error: t("offresForm.eSansEntreprise") };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (createAdminClient() as any).from("companies").update({ masquee: !visible }).eq("id", c.id);
  if (error) return { error: t("offresForm.eEnregistrement") };
  rafraichirFiche();
  revaliderPage("/espace-entreprise", "layout");
  return {};
}

export async function listerPhotos(): Promise<PhotoCoulisses[]> {
  const c = await ficheGeree();
  if (!c) return [];
  const { data } = await tablePhotos().select("id, url, legende, position").eq("company_id", c.id).order("position").order("created_at");
  return (data ?? []) as PhotoCoulisses[];
}

export async function ajouterPhoto(formData: FormData): Promise<{ error?: string; photo?: PhotoCoulisses }> {
  const t = await tRequete();
  try {
    const c = await ficheGeree();
    if (!c) return { error: t("offresForm.eSansEntreprise") };
    const actuelles = await listerPhotos();
    if (actuelles.length >= MAX_PHOTOS_COULISSES) return { error: t("coulisses.eMax", { n: MAX_PHOTOS_COULISSES }) };

    const admin = createAdminClient();
    const depot = await televerserCouverture(admin, c.id, formData.get("photo"), "coulisses");
    if (!depot.url) return { error: depot.avertissement ?? t("ficheForm.aEnvoi") };

    const position = actuelles.reduce((m, p) => Math.max(m, p.position), -1) + 1;
    const { data, error } = await tablePhotos().insert({ company_id: c.id, url: depot.url, position }).select("id, url, legende, position").single();
    if (error) return { error: t("offresForm.eEnregistrement") };
    rafraichirFiche();
    return { photo: data as PhotoCoulisses };
  } catch {
    return { error: t("offresForm.eGenerique") };
  }
}

export async function legenderPhoto(id: string, legende: string): Promise<{ error?: string }> {
  const t = await tRequete();
  const c = await ficheGeree();
  if (!c || !UUID.test(id)) return { error: t("offresForm.eAcces") };
  const texte = legende.replace(/\s+/g, " ").trim().slice(0, 90) || null;
  const { error } = await tablePhotos().update({ legende: texte }).eq("id", id).eq("company_id", c.id);
  if (error) return { error: t("offresForm.eEnregistrement") };
  rafraichirFiche();
  return {};
}

/** Nouvel ordre complet : seules les photos de la fiche sont prises en compte. */
export async function ordonnerPhotos(ids: string[]): Promise<{ error?: string }> {
  const t = await tRequete();
  const c = await ficheGeree();
  if (!c || !Array.isArray(ids) || ids.length > MAX_PHOTOS_COULISSES || !ids.every(i => UUID.test(i))) return { error: t("offresForm.eAcces") };
  for (const [position, id] of ids.entries()) {
    await tablePhotos().update({ position }).eq("id", id).eq("company_id", c.id);
  }
  rafraichirFiche();
  return {};
}

export async function retirerPhoto(id: string): Promise<{ error?: string }> {
  const t = await tRequete();
  const c = await ficheGeree();
  if (!c || !UUID.test(id)) return { error: t("offresForm.eAcces") };
  const { data } = await tablePhotos().select("url").eq("id", id).eq("company_id", c.id).maybeSingle();
  if (!data) return { error: t("offresForm.eAcces") };
  await tablePhotos().delete().eq("id", id).eq("company_id", c.id);
  // L'original et ses tailles quittent aussi le stockage, s'ils sont bien
  // dans le dossier de cette fiche.
  const chemin = String(data.url).split("/storage/v1/object/public/covers/")[1]?.split(/[?#]/)[0];
  if (chemin?.startsWith(`coulisses/${c.id}/`)) {
    await createAdminClient().storage.from("covers").remove([chemin, ...LARGEURS_VARIANTES.map(w => cheminVariante(chemin, w))]);
  }
  rafraichirFiche();
  return {};
}
