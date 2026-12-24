import { planDuSite } from "@/lib/planDuSite";
import { planEnXml } from "@/lib/planEnXml";

/**
 * Le plan du site, servi à /sitemap.xml (réécriture dans next.config.ts).
 *
 * Il n'est jamais fabriqué à la construction : la base y est très sollicitée,
 * la lecture expirait, et un plan de secours de 12 adresses partait en ligne
 * (2026-12-24). `generateStaticParams` vide = fabriqué à la première demande,
 * puis gardé une heure. Une lecture ratée lève : le dernier plan complet reste
 * servi, ou Google reçoit une erreur et réessaie, jamais un plan tronqué.
 */
export const revalidate = 3600;
export const maxDuration = 60;
export const generateStaticParams = async () => [] as { cle: string }[];

export async function GET(_: Request, { params }: { params: Promise<{ cle: string }> }) {
  if ((await params).cle !== "site") return new Response(null, { status: 404 });
  return new Response(planEnXml(await planDuSite()), { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
