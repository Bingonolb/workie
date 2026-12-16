import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";
import { entrepriseRecoit, lettreRequise } from "@/lib/candidatures";
import { candidaturesOuvertes } from "@/lib/ouverture";
import { urlOffre } from "@/lib/urlOffre";
import { meta } from "@/i18n/meta";
import { tServeur } from "@/i18n/page";
import { FormulairePostuler } from "./FormulairePostuler";
import { reprisePossible } from "@/lib/actions/candidatures";

export const dynamic = "force-dynamic";
export const generateMetadata = () => meta({ titre: "postuler.titre", indexer: false });

/** Une date limite dépassée : lue côté serveur, à chaque requête. */
function expiree(d: string | null): boolean {
  return !!d && new Date(d).getTime() < Date.now();
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Postuler à une offre, sans quitter Workie (Pro Max). La page est privée :
 * il faut un compte, pour que le candidat retrouve et puisse retirer ce qu'il
 * a envoyé.
 */
export default async function PagePostuler({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!candidaturesOuvertes || !UUID.test(id)) notFound();
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/postuler/${id}`)}`);

  const admin = createAdminClient();
  const { data } = await admin.from("job_offers")
    .select("id, title, is_active, expires_at, company_id, companies!inner(id, name, slug, masquee)")
    .eq("id", id).maybeSingle();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const o = data as any;
  if (!o || o.companies?.masquee) notFound();
  const t = await tServeur();
  const entreprise = o.companies.name as string;
  const retour = urlOffre({ id: o.id, title: o.title }, entreprise);
  const ouverte = o.is_active && !expiree(o.expires_at) && await entrepriseRecoit(o.company_id);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: deja } = await (admin.from("candidatures" as any) as any).select("id").eq("offre_id", id).eq("candidat_id", user.id).maybeSingle();
  const [{ data: profil }, reprise, lettreObligatoire] = await Promise.all([
    admin.from("profiles").select("full_name, email").eq("id", user.id).maybeSingle(),
    reprisePossible(),
    lettreRequise(o.company_id),
  ]);
  const [prenom, ...reste] = String(profil?.full_name ?? "").trim().split(/\s+/);

  return (
    <main style={{ maxWidth: 640, margin: "0 auto", padding: "24px 16px 120px" }}>
      <Link href={retour} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 13, color: "var(--text-muted)", textDecoration: "none", minHeight: 48, marginBottom: 4 }}>
        <ChevronLeft size={15} aria-hidden="true" /> {o.title}
      </Link>
      <h1 style={{ fontSize: "clamp(24px, 5vw, 30px)", fontWeight: 850, letterSpacing: "-0.02em", margin: "0 0 6px" }}>{t("postuler.titre")}</h1>
      <p style={{ fontSize: 15, color: "var(--text-muted)", margin: "0 0 24px" }}>{t("postuler.pour", { poste: o.title, entreprise })}</p>

      {deja ? (
        <div className="carte-postuler">
          <h2 style={{ fontSize: 18, fontWeight: 800, margin: "0 0 6px" }}>{t("postuler.dejaTitre")}</h2>
          <p style={{ color: "var(--text-muted)", margin: "0 0 18px" }}>{t("postuler.dejaTexte", { entreprise })}</p>
          <Link href="/mes-candidatures" className="btn btn-encre">{t("postuler.okVoir")}</Link>
        </div>
      ) : !ouverte ? (
        <div className="carte-postuler">
          <h2 style={{ fontSize: 18, fontWeight: 800, margin: "0 0 6px" }}>{t("postuler.fermeTitre")}</h2>
          <p style={{ color: "var(--text-muted)", margin: "0 0 18px" }}>{t("postuler.fermeTexte")}</p>
          <Link href={retour} className="btn btn-clair">{t("postuler.okRetour")}</Link>
        </div>
      ) : (
        <FormulairePostuler
          offre={o.id} entreprise={entreprise} retour={retour}
          initial={{ prenom: prenom ?? "", nom: reste.join(" "), email: profil?.email ?? user.email ?? "" }}
          reprise={reprise}
          lettreObligatoire={lettreObligatoire}
        />
      )}
      <style>{`.carte-postuler { background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 22px; }`}</style>
    </main>
  );
}
