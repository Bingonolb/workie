"use client";

import { useT } from "@/i18n/FournisseurLangue";
import type { Etape } from "@/lib/etapesCandidature";

/** Couleur et libellé d'une étape : le libellé porte le sens, la couleur ne fait qu'aider. */
const COULEURS: Record<Etape, string> = {
  recue: "#6b7280", examen: "#3b82f6", entretien: "#8b5cf6", retenue: "#10b981", non_retenue: "#ef4444",
};

export function PastilleEtape({ etape }: { etape: Etape }) {
  const t = useT();
  const c = COULEURS[etape] ?? "#6b7280";
  return (
    <span style={{ flexShrink: 0, fontSize: 12, fontWeight: 700, padding: "4px 10px", borderRadius: 999, background: `${c}1f`, color: c, whiteSpace: "nowrap" }}>
      {t(`cand.etape_${etape}`)}
    </span>
  );
}
