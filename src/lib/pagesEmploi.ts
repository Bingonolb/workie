import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { lu } from "@/lib/lu";
import { getSecteursEnLigne } from "@/lib/secteursEnLigne";
import { offresSynchro } from "@/lib/ouverture";
import { slugifier } from "@/lib/slugifier";
import { PAR_SLUG, compterPostes, type GroupeOffres, type Poste } from "@/lib/postes";

/**
 * Pages d'atterrissage SEO : /emploi, /emploi/{secteur}, /emploi/{canton},
 * /emploi/{secteur}/{canton}, /emploi/{ville}, /emploi/metier/{metier} et
 * /emploi/metier/{metier}/{canton}.
 *
 * Elles répondent aux recherches du type « entreprises horlogerie Genève ».
 * Tout est calculé à partir d'une seule lecture en cache des fiches en ligne
 * (quelques centaines de lignes) : aucune requête par page.
 *
 * Une page n'existe que si elle a du contenu : au moins MIN fiches propres au
 * canton. Google pénalise les pages quasi vides, et elles n'aident personne.
 * Les enseignes présentes dans toute la Suisse (canton « CH ») complètent une
 * page de canton, elles ne suffisent pas à la créer.
 */

export const MIN = 3;
/** Ou assez d'offres dont le poste s'y trouve, même sans employeur basé sur place. */
export const MIN_OFFRES = 10;

export const CANTONS: Record<string, { nom: string; dans: string; slug: string }> = {
  ZH: { nom: "Zurich", dans: "dans le canton de Zurich", slug: "zurich" },
  BE: { nom: "Berne", dans: "dans le canton de Berne", slug: "berne" },
  LU: { nom: "Lucerne", dans: "dans le canton de Lucerne", slug: "lucerne" },
  UR: { nom: "Uri", dans: "dans le canton d'Uri", slug: "uri" },
  SZ: { nom: "Schwytz", dans: "dans le canton de Schwytz", slug: "schwytz" },
  OW: { nom: "Obwald", dans: "dans le canton d'Obwald", slug: "obwald" },
  NW: { nom: "Nidwald", dans: "dans le canton de Nidwald", slug: "nidwald" },
  GL: { nom: "Glaris", dans: "dans le canton de Glaris", slug: "glaris" },
  ZG: { nom: "Zoug", dans: "dans le canton de Zoug", slug: "zoug" },
  FR: { nom: "Fribourg", dans: "dans le canton de Fribourg", slug: "fribourg" },
  SO: { nom: "Soleure", dans: "dans le canton de Soleure", slug: "soleure" },
  BS: { nom: "Bâle-Ville", dans: "dans le canton de Bâle-Ville", slug: "bale-ville" },
  BL: { nom: "Bâle-Campagne", dans: "dans le canton de Bâle-Campagne", slug: "bale-campagne" },
  SH: { nom: "Schaffhouse", dans: "dans le canton de Schaffhouse", slug: "schaffhouse" },
  AR: { nom: "Appenzell Rhodes-Extérieures", dans: "en Appenzell Rhodes-Extérieures", slug: "appenzell-rhodes-exterieures" },
  AI: { nom: "Appenzell Rhodes-Intérieures", dans: "en Appenzell Rhodes-Intérieures", slug: "appenzell-rhodes-interieures" },
  SG: { nom: "Saint-Gall", dans: "dans le canton de Saint-Gall", slug: "saint-gall" },
  GR: { nom: "Grisons", dans: "dans le canton des Grisons", slug: "grisons" },
  AG: { nom: "Argovie", dans: "dans le canton d'Argovie", slug: "argovie" },
  TG: { nom: "Thurgovie", dans: "dans le canton de Thurgovie", slug: "thurgovie" },
  TI: { nom: "Tessin", dans: "dans le canton du Tessin", slug: "tessin" },
  VD: { nom: "Vaud", dans: "dans le canton de Vaud", slug: "vaud" },
  VS: { nom: "Valais", dans: "dans le canton du Valais", slug: "valais" },
  NE: { nom: "Neuchâtel", dans: "dans le canton de Neuchâtel", slug: "neuchatel" },
  GE: { nom: "Genève", dans: "dans le canton de Genève", slug: "geneve" },
  JU: { nom: "Jura", dans: "dans le canton du Jura", slug: "jura" },
};

export { slugifier };

export type FicheEmploi = {
  id: string; slug: string; name: string; sector: string; subsector: string | null;
  city: string; canton: string | null; cover_url: string | null; cover_color: string | null;
  is_verified: boolean | null; score: number;
};

/**
 * Des dizaines de pages se préparent ensemble et demandent les mêmes chiffres :
 * elles attendent la même lecture au lieu d'en lancer chacune une.
 */
function uneSeuleFois<T>(lire: () => Promise<T>): () => Promise<T> {
  let enCours: Promise<T> | null = null;
  return () => (enCours ??= lire().finally(() => { enCours = null; }));
}

const lireFiches = uneSeuleFois(unstable_cache(
  async (): Promise<FicheEmploi[]> => {
    const enLigne = await getSecteursEnLigne();
    const { data } = await lu(() => createAdminClient()
      .from("companies")
      .select("id, slug, name, sector, subsector, city, canton, cover_url, cover_color, is_verified, score").eq("masquee" as never, false as never)
      .in("sector", enLigne)
      .order("score", { ascending: false })
      .limit(5000), "fiches des pages emploi");
    return ((data ?? []) as unknown as FicheEmploi[]).map(f => ({ ...f, score: Number(f.score) || 0 }));
  },
  ["pages-emploi-fiches"],
  { revalidate: 300, tags: ["companies", "secteurs-en-ligne"] }
));

export type Page =
  | { type: "secteur"; secteur: string; slug: string; fiches: FicheEmploi[] }
  | { type: "canton"; canton: string; slug: string; locales: FicheEmploi[]; nationales: FicheEmploi[] }
  | { type: "croise"; secteur: string; canton: string; slug: string; locales: FicheEmploi[]; nationales: FicheEmploi[] }
  | { type: "ville"; ville: string; canton: string; slug: string; o: number; employeurs: number; locales: FicheEmploi[] }
  | { type: "metier"; metier: string; canton: string | null; slug: string; o: number; employeurs: number }
  | { type: "poste"; poste: Poste; canton: string | null; slug: string; o: number; employeurs: number; recruteurs: { fiche: FicheEmploi; n: number }[] };

/** Noms sous lesquels une ville figure dans les offres. */
export const variantesVille = (ville: string) => (ville === "Winterthour" ? ["Winterthour", "Winterthur"] : ville === "Rapperswil-Jona" ? ["Rapperswil-Jona", "Rapperswil", "Jona"] : [ville]);

/** Ces domaines ont déjà leur page de secteur : deux pages pour « emploi finance » se feraient concurrence. */
const DEJA_SECTEUR = new Set(["finance", "droit", "logistique", "construction", "hotellerie"]);

/**
 * Les pages de ville et de métier : « emploi Lausanne », « job informatique ».
 * Une ville qui porte le nom de son canton (Genève, Zurich) garde la page du
 * canton : deux pages pour la même recherche se feraient concurrence.
 */
export function pagesVillesMetiers(c: Comptes, prises: Set<string>, fiches: FicheEmploi[]): Page[] {
  const pages: Page[] = [];
  // Un ou deux employeurs : la page ne ferait que répéter leur fiche.
  const assez = (x: { employeurs: number }) => x.employeurs >= MIN;
  for (const v of [...c.villes].sort((a, b) => b.n - a.n)) {
    const slug = slugifier(v.ville);
    if (!assez(v) || !CANTONS[v.canton] || !slug || slug === "offre" || slug === "metier" || prises.has(slug)) continue;
    prises.add(slug);
    pages.push({ type: "ville", ville: v.ville, canton: v.canton, slug, o: v.n, employeurs: v.employeurs, locales: fiches.filter(f => f.canton === v.canton && variantesVille(v.ville).includes(f.city)) });
  }
  for (const m of c.metiers) {
    if (!assez(m) || !/^[a-z]+$/.test(m.metier) || DEJA_SECTEUR.has(m.metier) || (m.canton && !CANTONS[m.canton])) continue;
    pages.push({ type: "metier", metier: m.metier, canton: m.canton, slug: `metier/${m.metier}${m.canton ? `/${CANTONS[m.canton].slug}` : ""}`, o: m.n, employeurs: m.employeurs });
  }
  // Les métiers précis (« infirmier », « comptable ») : ce que les gens tapent.
  const parId = new Map(fiches.map(f => [f.id, f]));
  for (const x of c.postes ?? []) {
    const poste = PAR_SLUG.get(x.poste);
    if (!poste || !assez(x) || prises.has(poste.slug) || (x.canton && !CANTONS[x.canton])) continue;
    pages.push({ type: "poste", poste, canton: x.canton, slug: `${poste.slug}${x.canton ? `/${CANTONS[x.canton].slug}` : ""}`, o: x.n, employeurs: x.employeurs,
      recruteurs: (x.premiers ?? []).flatMap(([id, n]) => { const fiche = parId.get(id); return fiche ? [{ fiche, n }] : []; }) });
  }
  return pages;
}

/** En dessous, une ville n'est plus proposée ni annoncée à Google, mais sa page répond encore. */
const VILLE_ANNONCEE = 20;

/** Une page dont les chiffres viennent du comptage par ville, métier ou poste. */
type Comptee = Extract<Page, { type: "ville" | "metier" | "poste" }>;
export const estComptee = (p: Page): p is Comptee => p.type === "ville" || p.type === "metier" || p.type === "poste";

export async function catalogueEmploi() {
  const [fiches, zones, comptes] = await Promise.all([lireFiches(), lireZones().catch(() => null), lireComptes().catch(() => null)]);
  const offres = (canton: string, secteur?: string) => (zones ?? []).reduce((n, z) => n + (z.canton === canton && (!secteur || z.secteur === secteur) ? z.n : 0), 0);
  const secteurs = new Map<string, FicheEmploi[]>();
  for (const f of fiches) secteurs.set(f.sector, [...(secteurs.get(f.sector) ?? []), f]);

  const nationales = fiches.filter(f => f.canton === "CH");
  const pages: Page[] = [];

  for (const [secteur, liste] of secteurs) {
    pages.push({ type: "secteur", secteur, slug: slugifier(secteur), fiches: liste });
  }
  for (const [code, c] of Object.entries(CANTONS)) {
    const locales = fiches.filter(f => f.canton === code);
    if (locales.length >= MIN || offres(code) >= MIN_OFFRES) pages.push({ type: "canton", canton: code, slug: c.slug, locales, nationales });
    for (const [secteur, liste] of secteurs) {
      const loc = liste.filter(f => f.canton === code);
      if (loc.length >= MIN || offres(code, secteur) >= MIN_OFFRES) {
        pages.push({
          type: "croise", secteur, canton: code, slug: `${slugifier(secteur)}/${c.slug}`,
          locales: loc, nationales: liste.filter(f => f.canton === "CH"),
        });
      }
    }
  }
  const comptees = comptes ? pagesVillesMetiers(comptes, new Set(pages.map(p => p.slug)), fiches) : [];
  const discrete = (p: Page) => p.type === "ville" && p.o < VILLE_ANNONCEE;
  pages.push(...comptees.filter(p => !discrete(p)));
  return { pages, discretes: comptees.filter(discrete), total: fiches.length, complet: zones !== null && comptes !== null };
}

export async function pageEmploi(slug: string): Promise<{ page: Page; pages: Page[] } | null> {
  const { pages, discretes, complet } = await catalogueEmploi();
  const page = pages.find(p => p.slug === slug) ?? discretes.find(p => p.slug === slug);
  // Chiffres illisibles : cette page existe peut-être. Lever garde la dernière
  // version en ligne, là où un « introuvable » la ferait sortir de Google.
  if (!page && !complet) throw new Error("offres par zone illisibles");
  return page ? { page, pages } : null;
}

export function nombre(p: Page): number {
  if (estComptee(p)) return p.employeurs;
  return p.type === "secteur" ? p.fiches.length : p.locales.length + p.nationales.length;
}

type Zone = { secteur: string; canton: string; n: number; employeurs: number };
const lireZones = uneSeuleFois(unstable_cache(
  async (): Promise<Zone[]> => {
    const { data, error } = await (createAdminClient().rpc("compter_offres_par_zone" as never, { avec_synchro: offresSynchro } as never) as unknown as PromiseLike<{ data: Zone[] | null; error: unknown }>);
    if (error || !data) throw new Error("offres par zone illisibles");
    return data.map(z => ({ ...z, n: Number(z.n), employeurs: Number(z.employeurs) }));
  },
  ["offres-par-zone-v2"],
  { revalidate: 3600, tags: ["companies", "secteurs-en-ligne"] }
));

export type Comptes = {
  villes: { ville: string; canton: string; n: number; employeurs: number }[];
  metiers: { metier: string; canton: string | null; n: number; employeurs: number }[];
  postes?: { poste: string; canton: string | null; n: number; employeurs: number; premiers?: [string, number][] }[];
};
const lireComptes = uneSeuleFois(unstable_cache(
  async (): Promise<Comptes> => {
    const { data, error } = await (createAdminClient().rpc("compter_offres_villes_metiers" as never, { avec_synchro: offresSynchro } as never) as unknown as PromiseLike<{ data: Comptes | null; error: unknown }>);
    if (error || !data) throw new Error("offres par ville et métier illisibles");
    const { data: groupes, error: e2 } = await (createAdminClient().rpc("offres_a_classer" as never, { avec_synchro: offresSynchro } as never) as unknown as PromiseLike<{ data: GroupeOffres[] | null; error: unknown }>);
    if (e2 || !groupes) throw new Error("offres par poste illisibles");
    return { ...data, postes: compterPostes(groupes) };
  },
  ["offres-villes-metiers-postes-4"],
  { revalidate: 3600, tags: ["companies", "secteurs-en-ligne"] }
));

/**
 * Combien d'offres ouvertes sur chaque page (le poste se trouve dans le
 * canton), et chez combien d'employeurs : mêmes règles que le filtre d'Explorer
 * vers lequel elle mène. Sans réponse de la base, 0 : la page reprend alors ses
 * textes sans chiffre, elle n'échoue jamais.
 */
export async function compteurOffres(): Promise<{ total: number; de: (p: Page) => number; employeurs: (p: Page) => number }> {
  const zones = await lireZones().catch(() => [] as Zone[]);
  const somme = (quoi: "n" | "employeurs", garde: (z: Zone) => boolean) => zones.reduce((s, z) => s + (garde(z) ? z[quoi] : 0), 0);
  type ParZone = Extract<Page, { type: "secteur" | "canton" | "croise" }>;
  const dans = (p: ParZone) => (z: Zone) => (p.type === "canton" || z.secteur === p.secteur) && (p.type === "secteur" || z.canton === p.canton);
  return {
    total: somme("n", () => true),
    de: p => (estComptee(p) ? p.o : somme("n", dans(p))),
    // Une entreprise n'a qu'un secteur : la somme par secteur ne compte pas
    // double. Pour un secteur entier, on compte ses fiches.
    employeurs: p => (estComptee(p) ? p.employeurs : p.type === "secteur" ? p.fiches.length : somme("employeurs", dans(p))),
  };
}

/** Explorer, sur les offres de cette page. */
export function lienOffres(p: Page): string {
  const q = new URLSearchParams({ vue: "offres" });
  if (p.type === "ville") q.set("q", p.ville);
  if (p.type === "metier") q.set("metier", p.metier);
  if (p.type === "poste" && p.poste.contrat) q.set("contrat", p.poste.contrat);
  else if (p.type === "poste") q.set("q", p.poste.q ?? p.poste.fr.split(" / ")[0]);
  if (p.type === "secteur" || p.type === "croise") q.set("sector", p.secteur);
  if (p.type !== "secteur" && p.canton) q.set("canton", p.canton);
  return `/explore?${q}`;
}
