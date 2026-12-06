import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSecteursEnLigne } from "@/lib/secteursEnLigne";

/**
 * Complétions du champ de recherche des offres : les mots réellement présents
 * dans les intitulés des offres en ligne, du plus fréquent au moins fréquent.
 * « comp » propose « Comptable », « Comptabilité »… La recherche elle-même
 * traduit et corrige ensuite ; ici, on aide seulement à finir le mot.
 *
 * Données publiques, recalculées toutes les heures.
 */
const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
// Mots trop généraux pour aider à choisir un poste.
const VIDES = new Set(["pour", "avec", "dans", "des", "les", "und", "oder", "fuer", "für", "mit", "the", "and", "with", "remote", "team", "senior", "junior", "head", "lead", "stage", "chez", "bei", "zur", "zum", "einer", "eine", "ihre", "vous", "votre"]);

// Seulement les offres visibles dans Explorer (secteurs en ligne), sinon le
// nombre annoncé ne correspondrait pas à la liste.
const frequences = unstable_cache(async (enLigne: string[]) => {
  const admin = createAdminClient();
  const { count } = await admin.from("job_offers").select("id, companies!inner(sector)", { count: "exact", head: true }).eq("is_active", true).in("companies.sector", enLigne);
  const pages = Math.ceil((count ?? 0) / 1000);
  const lots = await Promise.all(Array.from({ length: pages }, (_, i) =>
    admin.from("job_offers").select("title, companies!inner(sector)").eq("is_active", true).in("companies.sector", enLigne).order("id").range(i * 1000, i * 1000 + 999)));
  // Pour chaque forme sans accents, la graphie la plus courante et son nombre.
  const formes = new Map<string, { n: number; graphies: Map<string, number> }>();
  for (const l of lots) for (const r of (l.data ?? []) as { title: string | null }[]) {
    for (const brut of (r.title ?? "").split(/[\s/,;()|–-]+/)) {
      const mot = brut.replace(/[:*·.(].*$/, "").replace(/[^\p{L}]/gu, "");
      if (mot.length < 4) continue;
      const cle = sansAccents(mot);
      if (VIDES.has(cle)) continue;
      const f = formes.get(cle) ?? { n: 0, graphies: new Map() };
      f.n++;
      const g = mot.charAt(0).toUpperCase() + mot.slice(1).toLowerCase();
      f.graphies.set(g, (f.graphies.get(g) ?? 0) + 1);
      formes.set(cle, f);
    }
  }
  return [...formes].filter(([, f]) => f.n >= 3)
    .map(([cle, f]) => [cle, [...f.graphies].sort((a, b) => b[1] - a[1])[0][0], f.n] as [string, string, number])
    .sort((a, b) => b[2] - a[2]);
}, ["offres-suggestions"], { revalidate: 3600, tags: ["companies"] });

export async function GET(req: Request) {
  const q = sansAccents((new URL(req.url).searchParams.get("q") ?? "").trim()).slice(0, 40);
  if (q.length < 2) return NextResponse.json({ mots: [] });
  const liste = await frequences(await getSecteursEnLigne());
  const mots = liste.filter(([cle]) => cle.startsWith(q) && cle !== q).slice(0, 6).map(([, mot, n]) => ({ mot, n }));
  return NextResponse.json({ mots }, { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });
}
