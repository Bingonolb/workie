import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSecteursEnLigne } from "@/lib/secteursEnLigne";
import { offresSynchro } from "@/lib/ouverture";
import { CONTRATS, METIERS } from "@/lib/offres";
import { unstable_cache } from "next/cache";
import { motifSql } from "@/lib/postes";
import { analyser, motsDe, pertinence } from "@/lib/rechercheOffres";
import { COLONNES_OFFRE, versOffreAffichee, marquerPilotes } from "@/lib/offresAffichage";
import { localiserOffres } from "@/lib/traductionsEntreprises";
import { estOuverte } from "@/i18n/config";

/**
 * Les offres d'emploi d'Explorer, vue « Offres ».
 *
 * Mêmes filtres que la vue Entreprises (secteur, canton, langue), plus le
 * contrat. Ici, « langue » désigne la langue dans laquelle l'annonce est
 * écrite (colonne `langue`, déduite du texte à la synchro) : c'est elle qui
 * dit si l'on pourra lire l'offre, et y répondre.
 *
 * Chaque offre arrive avec son entreprise : le parti pris de Workie est de
 * choisir l'employeur autant que le poste. Seules les entreprises des
 * secteurs en ligne sont montrées, comme dans le reste d'Explorer.
 *
 * Données publiques, mises en cache deux minutes.
 */
const PAR_PAGE = 24;

/**
 * Une colonne de toutes les offres actives, lue sur la table elle-même et non
 * sur la vue : la vue recalcule l'alternance des employeurs (fenêtre sur toutes
 * les offres) à chaque appel, et vingt appels de suite coûtaient plusieurs
 * secondes au premier visiteur après chaque expiration du cache.
 */
async function toutesLesOffres<T>(colonne: string): Promise<T[]> {
  const admin = createAdminClient();
  const { count } = await admin.from("job_offers").select("id", { count: "exact", head: true }).eq("is_active", true);
  const pages = Math.ceil((count ?? 0) / 1000);
  const lots = await Promise.all(Array.from({ length: pages }, (_, i) =>
    admin.from("job_offers").select(colonne).eq("is_active", true).order("id").range(i * 1000, i * 1000 + 999)));
  return lots.flatMap(l => (l.data ?? []) as unknown as T[]);
}

/**
 * Les mots réellement présents dans les titres d'offres : la correction des
 * fautes de frappe s'appuie sur eux (« vendeue » → « vendeuse »). Lu une fois
 * toutes les dix minutes.
 */
const vocabulaire = unstable_cache(async () => {
  const mots = new Set<string>();
  for (const r of await toutesLesOffres<{ titre_norm: string | null }>("titre_norm")) for (const m of motsDe(r.titre_norm ?? "")) mots.add(m);
  return [...mots];
}, ["vocabulaire-offres"], { revalidate: 600, tags: ["companies"] });
/**
 * Les lieux où il y a des offres, en minuscules sans accents : un mot de la
 * recherche qui en est un filtre le lieu au lieu du titre.
 */
const villesOffres = unstable_cache(async () => {
  const compte = new Map<string, number>();
  for (const r of await toutesLesOffres<{ location: string | null }>("location")) {
    const v = (r.location ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
    if (v && v.length <= 30) compte.set(v, (compte.get(v) ?? 0) + 1);
  }
  return [...compte].filter(([, n]) => n >= 2).map(([v]) => v);
}, ["villes-offres"], { revalidate: 3600, tags: ["companies"] });
const LANGUES = new Set(["fr", "de", "en", "it"]);
const liste = (v: string | null) => (v ?? "").split(",").map(s => s.trim()).filter(Boolean);


export async function GET(req: Request) {
  // Chronométrage par étape, lisible dans l'en-tête Server-Timing.
  const t0 = performance.now(), etapes: string[] = [];
  const marque = (nom: string) => etapes.push(`${nom};dur=${Math.round(performance.now() - t0)}`);
  const p = new URL(req.url).searchParams;
  const page = Math.max(0, Math.min(200, Number(p.get("page")) || 0));
  const enLigne = await getSecteursEnLigne();
  const secteurs = liste(p.get("sector")).filter(s => enLigne.includes(s));
  const cantons = liste(p.get("canton")).filter(c => /^[A-Z]{2}$/.test(c));
  const langues = liste(p.get("langue")).map(l => l.toLowerCase()).filter(l => LANGUES.has(l));
  // « Non précisé » : l'employeur n'a pas indiqué le contrat (colonne vide).
  const NON_PRECISE = "Non précisé";
  const tous = liste(p.get("contrat"));
  const sansContrat = tous.includes(NON_PRECISE);
  const contrats = tous.filter(c => (CONTRATS as readonly string[]).includes(c));
  // Métier : la famille de postes (colonne `metier`, calculée à la synchro).
  const metiers = liste(p.get("metier")).filter(m => (METIERS as readonly string[]).includes(m));

  // Entreprises posées en tag dans la recherche (« #Rolex #Swatch »).
  const entreprises = [...new Set(liste(p.get("entreprise")).filter(e => /^[a-z0-9-]{1,80}$/.test(e)))].slice(0, 10);

  const admin = createAdminClient();
  // Leurs noms, pour afficher les tags quand la recherche arrive par un lien.
  const nommees = entreprises.length
    ? admin.from("companies").select("slug, name").in("slug", entreprises).in("sector", enLigne).eq("masquee" as never, false as never)
    : null;
  // La langue du site met ses offres devant : fr → FR, DE, EN, IT ; de → DE,
  // FR, EN, IT. Rien n'est exclu, l'ordre seulement change.
  const site = p.get("site");
  const rangLangue = site === "de" ? "rang_langue_de" : "rang_langue_fr";
  // Recherche « intelligente » (« vendeur 80% anglais ») : chaque métier
  // cherché dans les quatre langues, taux, langue et contrat compris.
  const saisie = (p.get("q") ?? "").slice(0, 120);
  marque("debut");
  const recherche = saisie.trim() ? analyser(saisie, new Set(await vocabulaire()), new Set(await villesOffres())) : null;

  // Les mêmes filtres, pour la liste légère (classement) comme pour la page.
  const construire = (colonnes: string, compter = true) => {
    let q = admin
      .from("offres_explorer" as "job_offers")
      .select(colonnes, compter ? { count: "exact" } : undefined)
      .in("companies.sector", secteurs.length ? secteurs : enLigne);
    if (!offresSynchro) q = q.is("source", null);
    // Canton du poste, pas du siège : un poste Coop à Genève est à Genève.
    // « CH » (toute la Suisse) n'est pas un lieu de travail : il n'écarte rien.
    if (cantons.length && !cantons.includes("CH")) q = q.in("canton" as "langue", cantons);
    if (entreprises.length) q = q.in("companies.slug", entreprises);
    if (langues.length) q = q.in("langue", langues);
    if (metiers.length) q = q.in("metier" as "langue", metiers);
    if (recherche) {
      if (recherche.metier) {
        q = q.filter("titre_norm", "match", motifSql(recherche.metier.re));
        if (recherche.metier.sauf) q = q.not("titre_norm", "match", motifSql(recherche.metier.sauf));
      }
      for (const g of recherche.groupes) q = q.or(g.map(v => `titre_norm.ilike."*${v}*"`).join(","));
      for (const l of recherche.lieux) q = q.or(l.map(v => `location.ilike."*${v}*"`).join(","));
      if (recherche.taux) q = q.lte("taux_min", recherche.taux).gte("taux_max", recherche.taux);
      if (recherche.partiel) q = q.lt("taux_min", 100);
      if (recherche.langues.length) q = q.in("langue", recherche.langues);
      if (recherche.contrats.length) q = q.in("contract_type", recherche.contrats);
    }
    if (sansContrat) q = q.or(["contract_type.is.null", ...(contrats.length ? [`contract_type.in.(${contrats.join(",")})`] : [])].join(","));
    else if (contrats.length) q = q.in("contract_type", contrats);
    // Vue offres_explorer : la plus récente de chaque entreprise d'abord,
    // puis la deuxième de chacune… Les employeurs alternent à l'écran.
    return q.order(rangLangue as "created_at").order("rang_entreprise" as "created_at").order("melange" as "created_at").order("id");
  };

  marque("analyse");
  let data: unknown[] | null = null, count: number | null = null;
  if (recherche?.groupes.length) {
    // Avec un métier cherché : classement par pertinence (le mot tapé avant
    // ses équivalents), l'alternance des employeurs départageant les égalités.
    // On classe toutes les offres trouvées sur une liste légère, puis on ne
    // charge en entier que celles de la page.
    // Trois tranches lues d'un coup, en parallèle et sans comptage (le total est
    // la longueur de la liste) ; deux de plus seulement si la troisième est pleine.
    // Lire une tranche, attendre son total, puis lire la suite coûtait ~0,5 s.
    const tranche = (i: number) => construire("id, titre_norm, companies!inner(sector)", false).range(i * 1000, i * 1000 + 999);
    const lots = await Promise.all([0, 1, 2].map(tranche));
    if ((lots[2].data ?? []).length === 1000) lots.push(...await Promise.all([3, 4].map(tranche)));
    if (lots.some(l => l.error)) return NextResponse.json({ offres: [], total: 0 }, { status: 500 });
    const legere = lots.flatMap(l => (l.data ?? []) as unknown as { id: string; titre_norm: string | null }[]);
    const classees = legere
      .map((o, i) => ({ id: o.id, s: pertinence(o.titre_norm ?? "", recherche), i }))
      .sort((a, b) => b.s - a.s || a.i - b.i);
    const ids = classees.slice(page * PAR_PAGE, page * PAR_PAGE + PAR_PAGE).map(o => o.id);
    count = classees.length;
    if (ids.length) {
      const { data: pageData, error } = await construire(COLONNES_OFFRE, false).in("id", ids);
      if (error) return NextResponse.json({ offres: [], total: 0 }, { status: 500 });
      const rang = new Map(ids.map((id, i) => [id, i]));
      data = ((pageData ?? []) as unknown as { id: string }[]).sort((a, b) => (rang.get(a.id) ?? 0) - (rang.get(b.id) ?? 0));
    } else data = [];
  } else {
    // « total=0 » : le Swipe et la suite d'une liste n'ont pas besoin du total,
    // et compter oblige la base à parcourir toutes les offres.
    const r = await construire(COLONNES_OFFRE, p.get("total") !== "0").range(page * PAR_PAGE, page * PAR_PAGE + PAR_PAGE - 1);
    if (r.error) return NextResponse.json({ offres: [], total: 0 }, { status: 500 });
    data = r.data; count = r.count;
  }

  marque("base");
  // « site » : la langue de la page (« langue » filtre celle des annonces).
  const offres = await marquerPilotes(await localiserOffres((data ?? []).map(versOffreAffichee), estOuverte(site) ? site : "fr"));

  marque("langue");
  return NextResponse.json({
    offres, total: count, parPage: PAR_PAGE,
    entreprises: (await nommees)?.data ?? [],
    // Ce que la recherche a compris, montré sous le champ.
    recherche: recherche ? { equivalences: recherche.equivalences, compris: recherche.compris } : null,
  }, {
    headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=86400", "Server-Timing": etapes.join(", ") },
  });
}
