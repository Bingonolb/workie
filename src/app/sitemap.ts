import type { MetadataRoute } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSecteursEnLigne } from "@/lib/secteursEnLigne";
import { catalogueEmploi } from "@/lib/pagesEmploi";
import { urlFiche } from "@/lib/urlFiche";
import { urlOffre } from "@/lib/urlOffre";
import { OUVERTES, type Langue } from "@/i18n/config";
import { langueCanonique } from "@/lib/langueCanonique";
import { adresse, BASE_URL } from "@/i18n/meta";
import { carteFiche } from "@/lib/carteFiche";

export const revalidate = 3600;

// Static pages with fixed last-modified dates (only changes on deploy)
const STATIC_LAST_MOD = new Date("2026-01-01");

type Page = Omit<MetadataRoute.Sitemap[number], "url"> & { chemin: string; langue?: Langue };

/**
 * Une page, une entrée par langue ouverte.
 *
 * Chaque entrée nomme ses équivalents dans les autres langues (hreflang),
 * comme le fait la page elle-même : le moteur relie /explore et /de/explore
 * au lieu d'y voir deux pages concurrentes. Tant que seul le français est
 * ouvert, rien ne change : une entrée par page, sans préfixe.
 */
function enLangues(pages: Page[]): MetadataRoute.Sitemap {
  return pages.flatMap(({ chemin, langue, ...reste }) => {
    // Une offre n'est pas traduite : une seule adresse, celle de sa langue.
    if (langue) return [{ url: adresse(chemin, langue), ...reste }];
    const languages: Record<string, string> = {};
    if (OUVERTES.length > 1) {
      for (const l of OUVERTES) languages[`${l}-CH`] = adresse(chemin, l);
      languages["x-default"] = adresse(chemin, "fr");
    }
    return OUVERTES.map(l => ({
      url: adresse(chemin, l),
      ...reste,
      ...(OUVERTES.length > 1 ? { alternates: { languages } } : {}),
    }));
  });
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: Page[] = [
    { chemin: "/",                lastModified: STATIC_LAST_MOD, changeFrequency: "daily",   priority: 1.0 },
    { chemin: "/explore",         lastModified: STATIC_LAST_MOD, changeFrequency: "hourly",  priority: 0.9 },
    { chemin: "/ranking",         lastModified: STATIC_LAST_MOD, changeFrequency: "hourly",  priority: 0.8 },
    { chemin: "/annonceurs",      lastModified: STATIC_LAST_MOD, changeFrequency: "monthly", priority: 0.6 },
    { chemin: "/cgu",             lastModified: STATIC_LAST_MOD, changeFrequency: "yearly",  priority: 0.2 },
    { chemin: "/confidentialite", lastModified: STATIC_LAST_MOD, changeFrequency: "yearly",  priority: 0.2 },
  ];

  try {
    // Admin client — no cookies needed, works in crawler context
    const admin = createAdminClient();
    const enLigne = await getSecteursEnLigne();

    // Pagination obligatoire : PostgREST plafonne toute requête à 1000 lignes
    // côté serveur, un .limit(5000) ne le contourne pas.
    const PAGE = 1000;
    const companies: { id: string; slug: string; created_at: string | null; name: string; city: string | null; subsector: string | null; cover_url: string | null }[] = [];
    for (let from = 0; from < 10_000; from += PAGE) {
      const { data, error } = await admin
        .from("companies")
        .select("id, slug, created_at, name, city, subsector, cover_url").eq("masquee" as never, false as never)
        .in("sector", enLigne)
        .order("score", { ascending: false })
        .range(from, from + PAGE - 1);
      if (error) throw new Error("plan du site illisible");
      if (!data || data.length === 0) break;
      companies.push(...data);
      if (data.length < PAGE) break;
    }

    // Pages par secteur et par canton : ce sont elles qui captent les
    // recherches du type « entreprises horlogerie Genève ».
    const { pages } = await catalogueEmploi();
    const emploiRoutes: Page[] = [
      { chemin: "/emploi", changeFrequency: "daily", priority: 0.8 },
      ...pages.map(p => ({
        chemin: `/emploi/${p.slug}`,
        changeFrequency: "daily" as const,
        priority: p.type === "croise" || ((p.type === "metier" || p.type === "poste") && p.canton) ? 0.6 : 0.7,
      })),
    ];

    // Une entrée par offre ouverte : la vue offres_explorer ne garde que les
    // offres actives, avec du texte, de fiches visibles.
    const offres: { id: string; company_id: string; title: string; langue: string | null; created_at: string | null; companies: { name: string } }[] = [];
    for (let from = 0; from < 40_000; from += PAGE) {
      const { data, error } = await admin.from("offres_explorer" as "job_offers")
        .select("id, company_id, title, langue, created_at, companies!inner(name, sector)")
        .in("companies.sector", enLigne).order("id").range(from, from + PAGE - 1);
      if (error) throw new Error("plan du site illisible");
      if (!data || data.length === 0) break;
      offres.push(...(data as unknown as typeof offres));
      if (data.length < PAGE) break;
    }
    const derniere = new Map<string, Date>();
    for (const o of offres) {
      const d = o.created_at ? new Date(o.created_at) : null;
      if (d && d <= new Date() && d > (derniere.get(o.company_id) ?? new Date(0))) derniere.set(o.company_id, d);
    }
    const companyRoutes: Page[] = companies.map(c => ({
      chemin: urlFiche(c),
      // Notre carte, dessinée ici : une image à nous, que Google peut montrer.
      // Les photos seules viennent de banques d'images, elles ne nous distinguent pas.
      images: c.cover_url ? [carteFiche(BASE_URL, c, "fr").replace(/&/g, "&amp;")] : undefined,
      // La fiche change quand une offre s'y ajoute, pas à sa création.
      lastModified: derniere.get(c.id) ?? (c.created_at ? new Date(c.created_at) : STATIC_LAST_MOD),
      changeFrequency: "daily" as const,
      priority: 0.8,
    }));

    const offreRoutes: Page[] = offres.map(o => ({
      chemin: urlOffre(o, o.companies.name),
      lastModified: o.created_at ? new Date(o.created_at) : undefined,
      changeFrequency: "weekly" as const,
      priority: 0.5,
      langue: langueCanonique(o.langue),
    }));

    return enLangues([...staticRoutes, ...emploiRoutes, ...companyRoutes, ...offreRoutes]);
  } catch (e) {
    // En service, lever garde le dernier plan complet : en publier un de six
    // pages dirait à Google que les autres n'existent plus. À la construction,
    // il n'y a pas encore de plan précédent.
    if (process.env.NEXT_PHASE !== "phase-production-build") throw e;
    return enLangues(staticRoutes);
  }
}
