import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";
import { ficheGeree } from "@/lib/actions/espaceEntreprise";
import { limiteDepassee } from "@/lib/compteEntreprise";
import { estPdf } from "@/lib/pdfCandidature";
import { accesDepuis } from "@/lib/candidatures";

/*
 * Le seul chemin par lequel un CV ou une lettre de motivation sort du stockage.
 *
 * Il n'existe aucun lien public ni aucun lien signé : un lien signé se
 * transmet, se colle dans une conversation, finit dans un historique ou un
 * journal, et reste valable pour n'importe qui jusqu'à son expiration. Ici,
 * chaque lecture repasse par la session : le candidat lui-même, les comptes
 * qui gèrent la fiche visée (abonnement actif), ou l'admin confirmé par son
 * code à 6 chiffres. Chaque lecture est inscrite.
 *
 * Le fichier est servi sans aucun droit : ni script, ni formulaire, ni mise
 * en cache, ni indexation, ni adresse d'origine transmise.
 */

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LECTURES_PAR_JOUR = 400;

const ENTETES_PRIVES = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  // « sandbox » : même un fichier piégé qui passerait les contrôles d'envoi
  // s'ouvre comme une origine vide, sans accès à la session de workie.ch.
  "Content-Security-Policy": "sandbox; default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};

function refus(statut: number) {
  return new NextResponse(statut === 401 ? "Connexion requise." : statut === 429 ? "Trop de lectures aujourd'hui." : "Document introuvable.", {
    status: statut, headers: { ...ENTETES_PRIVES, "Content-Type": "text/plain; charset=utf-8" },
  });
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const document = req.nextUrl.searchParams.get("doc") === "lettre" ? "lettre" : "cv";
  if (!UUID.test(id)) return refus(404);
  const user = await getUser();
  if (!user) return refus(401);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const table = (nom: string) => createAdminClient().from(nom as any) as any;
  const { data: c } = await table("candidatures")
    .select("id, candidat_id, company_id, etape, lu_le, cree_le, cv_chemin, cv_nom, lettre_chemin, lettre_nom").eq("id", id).maybeSingle();
  // Même réponse qu'il n'existe pas ou qu'il ne soit pas à vous : rien ne s'énumère.
  if (!c) return refus(404);

  let qualite: "candidat" | "entreprise" | null = null;
  if (c.candidat_id === user.id) qualite = "candidat";
  else {
    const fiche = await ficheGeree();
    // L'équipe actuelle seulement, et jamais l'administration : les documents
    // d'un candidat sont lus par lui et par l'entreprise à qui il les a
    // envoyés, et par personne d'autre.
    if (fiche && !fiche.vueAdmin && fiche.id === c.company_id) {
      const depuis = await accesDepuis(c.company_id);
      if (!depuis || new Date(c.cree_le).getTime() >= new Date(depuis).getTime()) qualite = "entreprise";
    }
  }
  if (!qualite) return refus(404);

  const chemin: string | null = document === "lettre" ? c.lettre_chemin : c.cv_chemin;
  const nom: string = (document === "lettre" ? c.lettre_nom : c.cv_nom) || `${document}.pdf`;
  if (!chemin) return refus(404);

  // Le lecteur PDF du navigateur recharge parfois le fichier (zoom, bouton
  // « télécharger ») : une relecture du même document par la même personne
  // dans les 10 minutes n'est ni recomptée ni réinscrite.
  const { data: recente } = await table("cv_consultations").select("id")
    .eq("candidature_id", c.id).eq("lecteur_id", user.id).eq("document", document)
    .gt("le", new Date(Date.now() - 10 * 60 * 1000).toISOString()).limit(1).maybeSingle();
  if (!recente && await limiteDepassee([[`cv:lecture:${user.id}`, LECTURES_PAR_JOUR]])) return refus(429);

  const { data: blob, error } = await createAdminClient().storage.from("cv").download(chemin);
  if (error || !blob) return refus(404);
  const octets = new Uint8Array(await blob.arrayBuffer());
  if (!estPdf(octets)) return refus(404);

  if (!recente) await table("cv_consultations").insert({ candidature_id: c.id, company_id: c.company_id, lecteur_id: user.id, qualite, document });
  if (qualite === "entreprise" && !c.lu_le) await table("candidatures").update({ lu_le: new Date().toISOString() }).eq("id", c.id).is("lu_le", null);

  // L'entreprise ouvre le dossier : il passe « en examen ». Seulement depuis
  // Workie même : un lien posé sur un autre site ne change rien.
  if (qualite === "entreprise" && c.etape === "recue" && req.headers.get("sec-fetch-site") === "same-origin") {
    await table("candidatures").update({ etape: "examen", maj_le: new Date().toISOString() }).eq("id", c.id).eq("etape", "recue");
  }

  const ascii = nom.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return new NextResponse(octets, {
    status: 200,
    headers: {
      ...ENTETES_PRIVES,
      "Content-Type": "application/pdf",
      "Content-Length": String(octets.byteLength),
      "Content-Disposition": `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nom)}`,
    },
  });
}

/** Une requête HEAD ne lit rien : elle ne doit ni s'inscrire au journal, ni faire avancer un dossier. */
export function HEAD() {
  return new NextResponse(null, { status: 405, headers: { ...ENTETES_PRIVES, Allow: "GET" } });
}
