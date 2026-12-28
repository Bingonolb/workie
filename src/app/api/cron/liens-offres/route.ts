import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { captureServerError } from "@/lib/monitoring";
import { verifierLiens } from "@/lib/synchroOffres/liens.mjs";

/**
 * Ouvre la page de chaque offre en ligne, au fil de la journée (vercel.json).
 *
 * La synchronisation lit la liste de l'employeur ; ici, on vérifie que l'offre
 * elle-même est toujours là. Chaque passage prend les plus anciennement vues.
 * Réservé à Vercel (CRON_SECRET), comme synchro-offres.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ erreur: "non autorisé" }, { status: 401 });
  }
  try {
    const { retirees, ...bilan } = await verifierLiens({ client: createAdminClient(), budgetMs: 220_000, journal: (l: string) => console.log(l) });
    if (retirees.length) revalidateTag("companies", {});
    for (const r of retirees) console.log(`Retirée, page disparue : ${r}`);
    console.log(`Liens : ${bilan.verifiees}/${bilan.aVerifier} ouvertes, ${bilan.disparues} disparues, ${bilan.inconnues} sans réponse claire, ${retirees.length} retirées`);
    return NextResponse.json({ ...bilan, retirees: retirees.length });
  } catch (e) {
    captureServerError(e, { action: "cron liens-offres" });
    return NextResponse.json({ erreur: "échec de la vérification" }, { status: 500 });
  }
}
