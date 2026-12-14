import { getCachedCompany, getCachedJobOffers } from "@/lib/actions/companies";
import { carteApercu } from "@/lib/carteApercu";
import { nomSecteur } from "@/i18n/secteurs";
import { nomVille } from "@/i18n/lieux";

/**
 * Aperçu d'une fiche partagée : sa photo, son nom, sa ville, son métier et le
 * nombre d'offres. Avant, la photo de couverture partait seule, sans nom ni
 * marque, et dans un format qui n'était pas celui annoncé.
 */
export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const langue = new URL(req.url).searchParams.get("l") === "de" ? "de" : "fr";
  const company = await getCachedCompany(id).catch(() => null);
  if (!company) return new Response("introuvable", { status: 404 });
  const offres = await getCachedJobOffers(id).catch(() => []);

  const ville = company.city && !/multi/i.test(company.city) ? nomVille(company.city, langue) : (langue === "de" ? "Ganze Schweiz" : "Toute la Suisse");
  const n = offres.length;
  return carteApercu({
    photoUrl: company.cover_url,
    titre: company.name,
    ligne: [ville, company.subsector || nomSecteur(company.sector, langue)].filter(Boolean).join("  ·  "),
    pastille: n === 0 ? null
      : langue === "de" ? `${n.toLocaleString("de-CH")} ${n > 1 ? "offene Stellen" : "offene Stelle"}`
      : `${n.toLocaleString("fr-CH")} ${n > 1 ? "offres d'emploi" : "offre d'emploi"}`,
  });
}
