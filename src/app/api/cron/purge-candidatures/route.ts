import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendAlerteAdmin } from "@/lib/email";

/**
 * Effacement automatique des candidatures (Pro Max) : 6 mois après leur
 * envoi, la ligne, le CV et la lettre disparaissent. C'est la promesse
 * faite au candidat au moment d'envoyer : elle ne dépend pas de l'entreprise.
 *
 * Seul Vercel peut l'appeler : il envoie « Authorization: Bearer CRON_SECRET ».
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const SIX_MOIS_MS = 183 * 24 * 3600 * 1000;

/** Le nettoyage s'est arrêté : l'administration le sait le jour même, pas dans six mois. */
async function echec(message: string, effacees: number) {
  await sendAlerteAdmin("échec de l'effacement des candidatures", [`Erreur : ${message}`, `${effacees} candidature(s) effacées avant l'arrêt.`], { libelle: "Voir Pro Max", chemin: "/admin/pro-max" });
  return NextResponse.json({ error: message, effacees }, { status: 500 });
}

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
    // Six mois depuis l'envoi, quoi que fasse l'entreprise ensuite : changer
    // l'étape d'un dossier ne doit pas suffire à le garder indéfiniment.
    const { data, error } = await table().select("id, cv_chemin, lettre_chemin").lt("cree_le", limite).limit(200);
    if (error) return echec(error.message, effacees);
    const lot = (data ?? []) as { id: string; cv_chemin: string; lettre_chemin: string | null }[];
    if (lot.length === 0) break;
    // Le fichier d'abord : une ligne sans fichier ne gêne personne, un fichier sans ligne ne s'effacerait plus.
    const { error: eFichiers } = await admin.storage.from("cv").remove(lot.flatMap(c => [c.cv_chemin, c.lettre_chemin].filter((x): x is string => !!x)));
    if (eFichiers) return echec(eFichiers.message, effacees);
    const { error: eLignes } = await table().delete().in("id", lot.map(c => c.id));
    if (eLignes) return echec(eLignes.message, effacees);
    effacees += lot.length;
  }
  // Les CV restés seuls : leur candidature a disparu avec l'offre, la fiche ou le compte.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: orphelins } = await (admin.rpc as any)("cv_orphelins", { p_limite: 500 });
  const noms = ((orphelins ?? []) as unknown[]).map(x => (typeof x === "string" ? x : Object.values(x as object)[0] as string)).filter(Boolean);
  if (noms.length) {
    const { error: eOrphelins } = await admin.storage.from("cv").remove(noms);
    if (eOrphelins) return echec(`fichiers seuls : ${eOrphelins.message}`, effacees);
  }
  // La promesse tient-elle ? Un dossier plus vieux que six mois et deux jours,
  // c'est que l'effacement prend du retard : on le dit.
  const { count: enRetard } = await table().select("id", { count: "exact", head: true }).lt("cree_le", new Date(Date.now() - SIX_MOIS_MS - 2 * 24 * 3600 * 1000).toISOString());
  if ((enRetard ?? 0) > 0) await sendAlerteAdmin("effacement des candidatures en retard", [`${enRetard} candidature(s) ont plus de six mois et deux jours.`, "Le nettoyage de nuit ne suit plus : à vérifier."], { libelle: "Voir Pro Max", chemin: "/admin/pro-max" });
  // Le journal des lectures, au-delà d'un an, n'aide plus à retrouver un abus.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (admin.from("cv_consultations" as any) as any).delete().lt("le", new Date(Date.now() - 365 * 24 * 3600 * 1000).toISOString());
  return NextResponse.json({ effacees, orphelins: noms.length });
}
