import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Effacement automatique des candidatures (Pro Max) : 6 mois après leur
 * dernière mise à jour, la ligne et le CV disparaissent. C'est la promesse
 * faite au candidat au moment d'envoyer : elle ne dépend pas de l'entreprise.
 *
 * Seul Vercel peut l'appeler : il envoie « Authorization: Bearer CRON_SECRET ».
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const SIX_MOIS_MS = 183 * 24 * 3600 * 1000;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  const admin = createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const table = () => admin.from("candidatures" as any) as any;
  const limite = new Date(Date.now() - SIX_MOIS_MS).toISOString();
  let effacees = 0;
  for (let tour = 0; tour < 20; tour++) {
    const { data, error } = await table().select("id, cv_chemin").lt("maj_le", limite).limit(200);
    if (error) return NextResponse.json({ error: error.message, effacees }, { status: 500 });
    const lot = (data ?? []) as { id: string; cv_chemin: string }[];
    if (lot.length === 0) break;
    // Le fichier d'abord : une ligne sans fichier ne gêne personne, un fichier sans ligne ne s'effacerait plus.
    const { error: eFichiers } = await admin.storage.from("cv").remove(lot.map(c => c.cv_chemin));
    if (eFichiers) return NextResponse.json({ error: eFichiers.message, effacees }, { status: 500 });
    const { error: eLignes } = await table().delete().in("id", lot.map(c => c.id));
    if (eLignes) return NextResponse.json({ error: eLignes.message, effacees }, { status: 500 });
    effacees += lot.length;
  }
  // Les CV restés seuls : leur candidature a disparu avec l'offre, la fiche ou le compte.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: orphelins } = await (admin.rpc as any)("cv_orphelins", { p_limite: 500 });
  const noms = ((orphelins ?? []) as unknown[]).map(x => (typeof x === "string" ? x : Object.values(x as object)[0] as string)).filter(Boolean);
  if (noms.length) await admin.storage.from("cv").remove(noms);
  return NextResponse.json({ effacees, orphelins: noms.length });
}
