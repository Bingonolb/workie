import { notFound } from "next/navigation";
import { candidaturesRecues } from "@/lib/actions/candidatures";
import { ficheGeree } from "@/lib/actions/espaceEntreprise";
import { boiteVisible } from "@/lib/candidatures";
import { tServeur } from "@/i18n/page";
import { BoiteCandidatures } from "./BoiteCandidatures";

export const dynamic = "force-dynamic";

/** Les candidatures reçues sur Workie (fiches pilotes Pro Max). */
export default async function PageCandidatures() {
  const fiche = await ficheGeree();
  if (!fiche || !(await boiteVisible(fiche.id))) notFound();
  const [liste, t] = await Promise.all([candidaturesRecues(), tServeur()]);
  return (
    <section style={{ display: "grid", gap: 14 }}>
      <div>
        <h2 style={{ fontSize: 20, fontWeight: 800, margin: "0 0 4px" }}>{t("cand.recuesTitre")}</h2>
        <p style={{ fontSize: 13.5, color: "var(--text-muted)", margin: 0, lineHeight: 1.55, maxWidth: "68ch" }}>{t("cand.recuesTexte")}</p>
      </div>
      <BoiteCandidatures liste={liste ?? []} lectureSeule={!!fiche.vueAdmin} />
      <p style={{ fontSize: 12.5, color: "var(--text-muted)", margin: 0 }}>{t("cand.conservation")}</p>
    </section>
  );
}
