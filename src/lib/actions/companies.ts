"use server";

import { entrepriseRecoit } from "@/lib/candidatures";
import { unstable_cache } from "next/cache";
import { ficheTestVisible } from "@/lib/fichesTest";
import { localiserEntreprises } from "@/lib/traductionsEntreprises";
import type { Langue } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { lu } from "@/lib/lu";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Company } from "@/lib/types";
import { CANTON_NAMES } from "@/lib/types";
import { getSecteursEnLigne } from "@/lib/secteursEnLigne";
import { offresSynchro } from "@/lib/ouverture";
import { cantonOffre, langueOffre, metierOffre, ORDRE_LANGUES } from "@/lib/offres";

function stripAccents(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function escapeLike(s: string) {
  return s.replace(/[%_\\]/g, "\\$&");
}

const SWIPE_PAGE_SIZE = 50;

/**
 * Ordre de priorité des langues selon la langue du site : la langue de
 * l'utilisateur d'abord, puis les autres. Les autres langues ne sont jamais
 * exclues, seulement montrées après ; le mélange se fait à l'intérieur de
 * chaque langue.
 */
function prioriteLangues(langue: Langue): string[] {
  return langue === "de" ? ["DE", "FR", "EN", "IT"] : ["FR", "DE", "EN", "IT"];
}

// Pour le mode swipe — premier batch seulement (lazy loading ensuite)
export async function getAllCompaniesForSwipe(filters?: {
  sector?: string;
  canton?: string;
  search?: string;
}) {
  return fetchSwipePage(filters, 0);
}

// Appelé depuis le client pour charger le prochain batch
export async function fetchSwipePage(
  filters: { sector?: string; canton?: string; langue?: string; search?: string } | undefined,
  offset: number,
  langue: Langue = "fr",
  graine?: number,
) {
  // Sans recherche : mélange tiré de la graine du paquet, langue de
  // l'utilisateur d'abord (voir prioriteLangues).
  if (!filters?.search && Number.isInteger(graine) && graine! >= 0 && graine! < 100) {
    const secteurs = liste(filters?.sector);
    const cantons = cantonsDemandes(filters?.canton, filters?.langue);
    const { data } = await createAdminClient().rpc("lister_entreprises_melangees_v3" as never, {
      graine, secteurs: secteurs.length ? secteurs : null, cantons: cantons.length ? cantons : null,
      anglais: liste(filters?.langue).includes("EN"), decalage: offset, taille: SWIPE_PAGE_SIZE,
      priorite: prioriteLangues(langue),
    } as never);
    const lignes = ((data ?? []) as unknown as (Company & { total: number })[]).map(({ total: _t, ...c }) => c as Company);
    return localiserEntreprises(lignes.filter(c => c.city?.trim()), langue);
  }
  const supabase = await createClient();
  let q = supabase
    .from("companies")
    .select(GRID_COLS).eq("masquee" as never, false as never)
    .order("profile_score", { ascending: false, nullsFirst: false })
    .order("score", { ascending: false, nullsFirst: false })
    .order("avg_rating", { ascending: false, nullsFirst: false })
    .order("name", { ascending: true })
    .range(offset, offset + SWIPE_PAGE_SIZE - 1);

  const secteurs = liste(filters?.sector);
  const cantons = cantonsDemandes(filters?.canton, filters?.langue);
  if (secteurs.length) q = q.in("sector", secteurs);
  if (cantons.length) q = q.in("canton", cantons);
  if (liste(filters?.langue).includes("EN")) q = q.or(ANGLAIS);
  if (filters?.search) {
    // Le nom et le sous-secteur, chacun dans la forme saisie et dans sa forme
    // sans accents. Chercher « brasserie » ne renvoyait rien alors que huit
    // fiches le portent en sous-secteur : le champ n'etait lu par aucune
    // recherche, et tout le travail de curation y restait invisible.
    const raw = filters.search.trim();
    const stripped = escapeLike(stripAccents(raw));
    const original = escapeLike(raw);
    const motifs = stripped !== original ? [original, stripped] : [original];
    q = q.or(
      motifs
        .flatMap(m => [`name.ilike.%${m}%`, `subsector.ilike.%${m}%`])
        .join(",")
    );
  }

  const { data } = await q;
  // Une entreprise sans ville rendrait une pastille vide sur la carte : elle
  // reste ecartee.
  //
  // L'absence d'etiquettes, elle, n'ecarte plus rien. Ce filtre datait du
  // temps ou la carte du swipe les affichait ; elle montre desormais le nom,
  // le metier, la ville et la description, et aucun de ces champs n'en depend.
  // La consequence etait severe et silencieuse : nettoyer une fiche, donc lui
  // retirer ses etiquettes, la faisait disparaitre du swipe. Sur quarante
  // entreprises en Alimentation, trente-cinq etaient invisibles, precisement
  // les mieux tenues.
  return localiserEntreprises((data ?? []).filter(c => c.city?.trim()) as Company[], langue);
}


import { GRID_PAGE_SIZE, COMPANY_PUBLIC_COLS } from "@/lib/actions/columns";

/**
 * Un paramètre d'URL en liste : « GE,VD » devient ["GE", "VD"].
 *
 * La règle des filtres est « ou » à l'intérieur d'une liste, « et » entre les
 * listes : cocher deux cantons élargit la zone, ajouter un secteur resserre le
 * métier. Un filtre qui ne sait cocher qu'une valeur oblige à chercher deux
 * fois pour une question unique.
 */
function liste(valeur: string | undefined): string[] {
  return (valeur ?? "").split(",").map(v => v.trim()).filter(Boolean);
}

/** Langues officielles par canton, comme à l'affichage d'une fiche. */
const CANTONS_PAR_LANGUE: Record<string, string[]> = {
  FR: ["GE", "VD", "NE", "JU", "BE", "FR", "VS", "CH"],
  DE: ["BE", "FR", "VS", "GR", "ZH", "LU", "UR", "SZ", "OW", "NW", "GL", "ZG",
       "SO", "BS", "BL", "SH", "AR", "AI", "SG", "AG", "TG", "CH", "FL"],
  IT: ["TI", "GR", "CH"],
};

/**
 * L'anglais ne suit pas le territoire.
 *
 * Il se déduit de ce que la fiche porte déjà : une enseigne présente dans tout
 * le pays, une grande maison, ou un site qui n'est pas en « .ch ».
 */
const ANGLAIS = "canton.eq.CH,employee_range.in.(1001-5000,5001-10000,10001+),website_url.not.ilike.%.ch";

/**
 * Les cantons réellement demandés : ceux qu'on a cochés, croisés avec ceux où
 * l'on parle les langues choisies. Sans canton coché, la langue décide seule.
 */
function cantonsDemandes(canton: string | undefined, langue: string | undefined): string[] {
  const coches = liste(canton);
  const langues = liste(langue).filter(l => l !== "EN");
  if (!langues.length) return coches;
  const parLangue = [...new Set(langues.flatMap(l => CANTONS_PAR_LANGUE[l] ?? []))];
  return coches.length ? coches.filter(c => parLangue.includes(c)) : parLangue;
}

const GRID_COLS = "id,slug,name,sector,subsector,city,canton,employee_range,avg_rating,review_count,cover_url,cover_color,logo_url,score,is_verified,description,profile_score";

// Cached grid fetcher — no cookies(), uses adminClient, safe to cache across requests.
// All users with the same filters share one DB query per 60s instead of N.
const _fetchGridPageCached = unstable_cache(
  async (
    filters: { sector?: string; canton?: string; langue?: string; sort?: string; graine?: number },
    page: number,
    langueSite: Langue = "fr",
  ): Promise<{ companies: Company[]; total: number }> => {
    const admin = createAdminClient();

    // Mélange sur la totalité du catalogue, fait en base : trier côté client
    // ne mélangerait que la page déjà chargée, et il est impossible de
    // rapatrier cent mille entreprises pour les battre dans le navigateur.
    // « recent » est le nom du tri par défaut, pas un tri explicite : le
    // traiter comme tel faisait échouer la condition et les pages suivantes
    // revenaient dans l'ordre classique, alors que la première était mélangée.
    // Les deux ordres se chevauchaient — mesuré, 4 entreprises en double sur
    // 168 chargées, toutes issues du premier lot.
    const triExplicite = filters.sort && filters.sort !== "recent" ? filters.sort : undefined;

    const secteurs = liste(filters.sector);
    const cantons = cantonsDemandes(filters.canton, filters.langue);
    const anglais = liste(filters.langue).includes("EN");

    if (!triExplicite && filters.graine !== undefined) {
      // La langue de l'utilisateur d'abord, mélangée ; puis les autres.
      const { data } = await lu(() => admin.rpc("lister_entreprises_melangees_v3" as never, {
        graine: filters.graine,
        secteurs: secteurs.length ? secteurs : null,
        cantons: cantons.length ? cantons : null,
        anglais,
        decalage: page * GRID_PAGE_SIZE,
        taille: GRID_PAGE_SIZE,
        priorite: prioriteLangues(langueSite),
      } as never), "grille");
      const lignes = (data ?? []) as unknown as (Company & { total: number })[];
      return {
        companies: lignes.map(({ total: _t, ...c }) => c) as Company[],
        total: Number(lignes[0]?.total ?? 0),
      };
    }

    let q = admin
      .from("companies")
      .select(GRID_COLS, { count: "exact" }).eq("masquee" as never, false as never)
      .in("sector", await getSecteursEnLigne())

    if (secteurs.length) q = q.in("sector", secteurs);
    if (cantons.length) q = q.in("canton", cantons);
    if (anglais) q = q.or(ANGLAIS);

    switch (triExplicite) {
      case "rating":
        q = q
          .order("avg_rating",   { ascending: false, nullsFirst: false })
          .order("review_count", { ascending: false, nullsFirst: false })
          .order("name",         { ascending: true });
        break;
      case "reviews":
        q = q
          .order("review_count", { ascending: false, nullsFirst: false })
          .order("avg_rating",   { ascending: false, nullsFirst: false })
          .order("name",         { ascending: true });
        break;
      case "score":
        q = q
          .order("score",      { ascending: false, nullsFirst: false })
          .order("avg_rating", { ascending: false, nullsFirst: false })
          .order("name",       { ascending: true });
        break;
      case "name":
        q = q.order("name", { ascending: true });
        break;
      default:
        q = q
          .order("profile_score", { ascending: false, nullsFirst: false })
          .order("score",         { ascending: false, nullsFirst: false })
          .order("avg_rating",    { ascending: false, nullsFirst: false })
          .order("name",          { ascending: true });
    }

    const { data, count, error } = await q.range(
      page * GRID_PAGE_SIZE,
      (page + 1) * GRID_PAGE_SIZE - 1
    );

    // Échec de lecture : erreur levée, jamais une grille vide mise en cache.
    if (error) throw new Error(`grille illisible : ${error.message}`);
    return { companies: (data ?? []) as Company[], total: count ?? 0 };
  },
  ["grid-page-v3"],
  { revalidate: 60, tags: ["companies"] }
);

/**
 * Une page de la grille.
 *
 * Quand aucun tri explicite n'est demandé, l'ordre est mélangé à partir d'une
 * graine. L'explorateur montrait sinon éternellement les mêmes entreprises en
 * tête, ce qui le rendait inutile : on y voyait toujours la même chose.
 *
 * La graine appartient à la session du visiteur et ne change pas tant qu'il
 * navigue — sans quoi la pagination répéterait ou sauterait des entreprises.
 * Elle est bornée à cent valeurs : assez pour que deux visites successives
 * diffèrent, assez peu pour que le cache reste partagé entre visiteurs plutôt
 * que d'être recalculé pour chacun.
 */
export async function fetchGridPage(
  filters: { sector?: string; canton?: string; langue?: string; sort?: string; graine?: number },
  page: number,
  langue: Langue = "fr",
): Promise<{ companies: Company[]; total: number }> {
  const r = await _fetchGridPageCached(filters, page, langue);
  return { ...r, companies: await localiserEntreprises(r.companies, langue) };
}

export const getCachedCompany = unstable_cache(
  async (id: string) => {
    const admin = createAdminClient();
    const [{ data }, enLigne] = await Promise.all([
      lu(() => admin.from("companies").select(COMPANY_PUBLIC_COLS).eq("masquee" as never, false as never).eq("id", id).maybeSingle(), "fiche"),
      getSecteursEnLigne(),
    ]);
    // Une fiche d'une catégorie pas encore publiée n'existe pas pour le public.
    const ligne = data as unknown as { sector: string; slug: string } | null;
    if (ligne && !enLigne.includes(ligne.sector) && !ficheTestVisible(ligne.slug)) return null;
    return data as Company | null;
  },
  ["company-v2"],
  { revalidate: 60, tags: ["companies"] }
);

/**
 * Offres d'emploi et entreprises voisines : deux données publiques, identiques
 * pour tous les visiteurs, qui étaient pourtant réinterrogées à chaque
 * affichage de fiche. Mesuré en production, une fiche coûtait environ 200 ms
 * là où /explore répondait en 5 ms depuis son cache.
 */
type OffrePublique = {
  id: string; title: string; location: string | null; contract_type: string | null;
  work_mode: string | null; experience_level: string | null; apply_url: string | null;
  description: string | null; missions: string | null; requirements: string | null;
  avantages: string | null; taux_min: number | null; taux_max: number | null;
  entree: string | null; langues: string[] | null; created_at: string | null; source: string | null;
  metier: string | null;
  canton?: string | null;
};

export const getCachedJobOffers = unstable_cache(
  async (companyId: string) => {
    const admin = createAdminClient();
    // Lecture par pages : la base rend au plus 1000 lignes à la fois, et Coop
    // a près de deux mille offres (la fiche affichait « 1000 offres »).
    const data: unknown[] = [];
    // Le canton de l'entreprise départage les localités homonymes (Buchs, Reinach).
    const { data: fiche } = await admin.from("companies").select("canton").eq("id", companyId).maybeSingle();
    const cantonFiche = fiche?.canton ?? null;
    // Entreprise pilote Pro Max : le bouton de chaque offre mène au formulaire Workie.
    const surWorkie = await entrepriseRecoit(companyId);
    for (let de = 0; de < 10000; de += 1000) {
      let q = admin
        .from("job_offers")
        .select("id, title, location, contract_type, work_mode, experience_level, apply_url, description, missions, requirements, avantages, taux_min, taux_max, entree, langues, created_at, source, metier")
        .eq("company_id", companyId)
        .eq("is_active", true)
        // Une offre expirée ne s'affiche plus (au pire 5 minutes de retard, le temps du cache).
        .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`);
      // Offres synchronisées depuis le site de l'employeur : visibles là où
      // OFFRES_SYNCHRO = 1. La base est commune à l'essai et au site.
      if (!offresSynchro) q = q.is("source", null);
      const demande = q.order("created_at", { ascending: false }).order("id").range(de, de + 999);
      const { data: page } = await lu(() => demande, "offres de la fiche");
      data.push(...(page ?? []));
      if ((page ?? []).length < 1000) break;
    }
    // `source` est récente : les types générés de la base ne la connaissent pas encore.
    // Regroupées par langue (français, allemand, anglais, italien), les plus
    // récentes d'abord dans chaque groupe (tri stable).
    const rang = (o: OffrePublique) => ORDRE_LANGUES.indexOf(langueOffre(o.title, o.description ?? o.missions));
    // Une offre synchronisée sans texte ne s'affiche pas (même règle que la
    // vue offres_explorer) ; la synchro de la nuit suivante la complète.
    return ((data ?? []) as unknown as (OffrePublique & { source?: string | null })[])
      .filter(o => !o.source || (o.description ?? "").length >= 40)
      // Une offre saisie à la main depuis le tableau de bord n'a pas encore
      // de métier : on le calcule avec la même règle que la synchronisation.
      .map(o => (o.metier ? o : { ...o, metier: metierOffre(o.title, o.description ?? o.missions) }))
      // Le canton du lieu, pour le menu « Tous les cantons » du panneau des offres.
      .map(o => ({ ...o, canton: cantonOffre(o.location, cantonFiche), ...(surWorkie ? { surWorkie: true } : {}) }))
      .sort((a, b) => rang(a) - rang(b));
  },
  ["job-offers"],
  { revalidate: 300, tags: ["companies"] }
);

export const getCachedSimilarCompanies = unstable_cache(
  async (sector: string, excludeId: string) => {
    const admin = createAdminClient();
    const { data } = await admin
      .from("companies")
      .select("id, slug, name, city, avg_rating, review_count, cover_url, cover_color, is_verified, sector, subsector").eq("masquee" as never, false as never)
      .in("sector", await getSecteursEnLigne())
      .eq("sector", sector)
      .neq("id", excludeId)
      .order("score", { ascending: false })
      .limit(4);
    return data ?? [];
  },
  ["similar-companies-v2"],
  { revalidate: 300, tags: ["companies"] }
);

/** Une entreprise telle qu'elle apparaît dans une suggestion. */
export type Suggestion = {
  id: string; slug?: string | null; name: string; city: string; canton: string | null;
  cover_url: string | null; cover_color: string | null;
  is_verified: boolean | null; sector: string; subsector: string | null;
};

const COLONNES_SUGGESTION = "id, slug, name, city, canton, cover_url, cover_color, is_verified, sector, subsector";

/**
 * De quoi cliquer, toujours, quelle que soit la fiche.
 *
 * Les suggestions ne venaient que du secteur, et quatre au plus. Une fiche
 * dont le secteur ne compte que deux entreprises se retrouvait donc en cul-de-
 * sac : on la lisait, et il n'y avait nulle part où aller. Or c'est là que se
 * décide la visite suivante.
 *
 * Quatre sources, de la plus proche à la plus large, et on s'arrête dès qu'il
 * y a de quoi remplir. Chaque groupe dit d'où il vient : « le même métier »
 * n'est pas « à côté », et le lecteur doit pouvoir faire la différence.
 */
export const getCachedSuggestions = unstable_cache(
  async (
    companyId: string,
    sector: string,
    subsector: string | null,
    canton: string | null,
  ): Promise<{ titre: string; genre: "metier" | "secteur" | "canton" | "populaires"; valeur: string; entreprises: Suggestion[] }[]> => {
    const admin = createAdminClient();
    const enLigne = await getSecteursEnLigne();
    const req = (colonne: "subsector" | "sector" | "canton", valeur: string) =>
      admin.from("companies")
        .select(COLONNES_SUGGESTION).eq("masquee" as never, false as never)
        .in("sector", enLigne)
        .eq(colonne, valeur)
        .neq("id", companyId)
        .order("score", { ascending: false })
        .limit(8);

    const [memeMetier, memeSecteur, memeCanton, lesPlusVues] = await Promise.all([
      subsector ? req("subsector", subsector) : Promise.resolve({ data: [] }),
      req("sector", sector),
      canton ? req("canton", canton) : Promise.resolve({ data: [] }),
      admin.from("companies").select(COLONNES_SUGGESTION).eq("masquee" as never, false as never).in("sector", enLigne).neq("id", companyId)
        .order("score", { ascending: false }).limit(8),
    ]);

    // Une entreprise ne se propose qu'une fois, dans le groupe le plus proche
    // où elle apparaît : la revoir plus bas ferait croire à un catalogue court.
    const dejaVues = new Set<string>([companyId]);
    const garder = (lignes: unknown, max: number): Suggestion[] => {
      const out: Suggestion[] = [];
      for (const c of ((lignes ?? []) as Suggestion[])) {
        if (dejaVues.has(c.id)) continue;
        dejaVues.add(c.id);
        out.push(c);
        if (out.length === max) break;
      }
      return out;
    };

    const groupes = [
      { titre: subsector ? `Aussi dans « ${subsector} »` : "", genre: "metier" as const, valeur: subsector ?? "", entreprises: garder(memeMetier.data, 4) },
      { titre: `Dans ${sector}`, genre: "secteur" as const, valeur: sector, entreprises: garder(memeSecteur.data, 4) },
      { titre: canton ? `Dans le canton de ${CANTON_NAMES[canton] ?? canton}` : "", genre: "canton" as const, valeur: canton ?? "", entreprises: garder(memeCanton.data, 4) },
      { titre: "Les plus populaires", genre: "populaires" as const, valeur: "", entreprises: garder(lesPlusVues.data, 4) },
    ];
    return groupes.filter(g => g.titre && g.entreprises.length > 0);
  },
  ["suggestions-entreprise-v3"],
  { revalidate: 300, tags: ["companies"] }
);

/** Photos « En coulisses » d'une fiche, dans l'ordre choisi par l'entreprise. */
export const getCachedPhotosCoulisses = unstable_cache(
  async (companyId: string) => {
    // Table hors des types générés.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data } = await (createAdminClient() as any).from("company_photos")
      .select("id, url, legende").eq("company_id", companyId).order("position").order("created_at").limit(8);
    return (data ?? []) as { id: string; url: string; legende: string | null }[];
  },
  ["photos-coulisses"],
  { revalidate: 300, tags: ["companies"] }
);
