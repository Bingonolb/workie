import { createAdminClient } from "@/lib/supabase/admin";
import { getCachedCompany } from "@/lib/actions/companies";
import { carteApercu } from "@/lib/carteApercu";
import { traducteur } from "@/i18n/serveur";
import { libelleContrat } from "@/i18n/contrat";
import { nomVille } from "@/i18n/lieux";

/**
 * Aperçu d'une offre partagée : l'intitulé du poste en grand, l'employeur
 * au-dessus, le lieu, et le contrat et le taux en pastille, sur la photo de
 * l'employeur. Une offre partagée arrivait jusqu'ici sans aucune image.
 */
export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const langue = new URL(req.url).searchParams.get("l") === "de" ? "de" : "fr";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("introuvable", { status: 404 });
  const { data } = await createAdminClient().from("job_offers")
    .select("title, location, contract_type, taux_min, taux_max, company_id").eq("id", id).maybeSingle();
  // L'employeur doit être visible du public (catégorie en ligne, fiche non masquée).
  const company = data ? await getCachedCompany(data.company_id as string).catch(() => null) : null;
  if (!data || !company) return new Response("introuvable", { status: 404 });

  const t = await traducteur(langue);
  const a = Number(data.taux_min) || null, b = Number(data.taux_max) || null;
  const taux = a || b ? (a && b && a !== b ? `${a}-${b} %` : `${b ?? a} %`) : null;
  const contrat = libelleContrat(t, data.contract_type as string | null);
  return carteApercu({
    photoUrl: company.cover_url,
    petitTitre: company.name,
    titre: String(data.title ?? ""),
    ligne: data.location ? nomVille(String(data.location), langue) : company.city ? nomVille(company.city, langue) : null,
    pastille: [contrat, taux].filter(Boolean).join("  ·  ") || null,
  });
}
