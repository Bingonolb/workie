import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { FICHES_TEST, fichesTestActives } from "@/lib/fichesTest";

/**
 * Recherche d'entreprises.
 *
 * Le classement est fait en base, par `rechercher_entreprises`. C'est
 * délibéré : la version précédente enchaînait quatre requêtes `ilike` puis
 * triait en JavaScript, et surtout elle retirait les accents de la saisie sans
 * les retirer de la colonne. Chercher « etat de geneve » dans une colonne
 * contenant « État de Genève » ne pouvait donc pas aboutir — le traitement
 * empêchait la correspondance au lieu de l'aider. La ponctuation n'était pas
 * traitée du tout, d'où l'échec de « JP Morgan » face à « J.P. Morgan ».
 *
 * Les deux côtés sont désormais normalisés de la même façon — minuscules, sans
 * accents, sans ponctuation — et le classement suit six paliers, du nom exact
 * à la simple ressemblance, ce qui absorbe les fautes de frappe. Deux index
 * couvrent les deux usages : préfixe et trigramme.
 */

type Resultat = {
  id: string;
  slug: string | null;
  name: string;
  city: string;
  sector: string;
  logo_url: string | null;
};

// Mémoire courte partagée par les requêtes d'une même instance : une frappe au
// clavier déclenche plusieurs appels rapprochés, souvent identiques.
const cache = new Map<string, { data: Resultat[]; expire: number }>();
const DUREE_CACHE = 30_000;
const MAX_ENTREES = 500;

function purger() {
  const maintenant = Date.now();
  for (const [k, v] of cache) {
    if (v.expire < maintenant) cache.delete(k);
    if (cache.size <= MAX_ENTREES) break;
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 1) return NextResponse.json({ companies: [] });

  const cle = q.toLowerCase().replace(/\s+/g, " ");
  const enCache = cache.get(cle);
  if (enCache && enCache.expire > Date.now()) {
    return NextResponse.json({ companies: enCache.data }, {
      headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" },
    });
  }

  const supabase = await createClient();
  // Vingt, et non huit. « banque » ramene largement plus de huit maisons :
  // s'arreter la, c'est cacher celle qu'on cherche derriere un plafond
  // invisible, sans le dire.
  const { data, error } = await supabase.rpc("rechercher_entreprises", { terme: q, nb: 30 });

  if (error) {
    // Un échec n'est pas « aucun résultat » : le client doit pouvoir faire la
    // différence pour garder l'affichage précédent et réessayer.
    return NextResponse.json({ companies: [], error: true }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  let companies: Resultat[] = (data ?? []).map(
    (r: Resultat & { rang: number; ressemblance: number }) => ({
      id: r.id, slug: r.slug, name: r.name, city: r.city, sector: r.sector, logo_url: r.logo_url,
    })
  );

  // Hors production, les fiches de test se trouvent comme les autres : la
  // recherche en base ne voit que les catégories publiées.
  if (fichesTestActives) {
    const terme = q.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").trim();
    const { data: tests } = await createAdminClient().from("companies")
      .select("id, slug, name, city, sector, logo_url").eq("masquee" as never, false as never).in("slug", [...FICHES_TEST]).ilike("nom_normalise", `%${terme}%`);
    companies = [...((tests ?? []) as Resultat[]), ...companies.filter(c => !FICHES_TEST.has(c.slug ?? ""))];
  }

  if (cache.size >= MAX_ENTREES) purger();
  cache.set(cle, { data: companies, expire: Date.now() + DUREE_CACHE });

  return NextResponse.json({ companies }, {
    headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" },
  });
}
