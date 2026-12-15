import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { candidaturesOuvertes } from "@/lib/ouverture";
import { mesCandidatures } from "@/lib/actions/candidatures";
import { meta } from "@/i18n/meta";
import { tServeur } from "@/i18n/page";
import { ListeMesCandidatures } from "./ListeMesCandidatures";

export const dynamic = "force-dynamic";
export const generateMetadata = () => meta({ titre: "cand.mesTitre", indexer: false });

/** Les candidatures envoyées sur Workie par le compte connecté. Page privée, jamais en cache. */
export default async function PageMesCandidatures() {
  if (!candidaturesOuvertes) notFound();
  if (!(await getUser())) redirect("/login?next=/mes-candidatures");
  const [liste, t] = await Promise.all([mesCandidatures(), tServeur()]);
  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "28px 16px 120px" }}>
      <h1 style={{ fontSize: "clamp(24px, 5vw, 30px)", fontWeight: 850, letterSpacing: "-0.02em", margin: "0 0 6px" }}>{t("cand.mesTitre")}</h1>
      <p style={{ fontSize: 14.5, color: "var(--text-muted)", margin: "0 0 22px", lineHeight: 1.55 }}>{t("cand.mesTexte")}</p>
      <ListeMesCandidatures liste={liste} />
    </main>
  );
}
