"use client";

import { useState } from "react";
import { Share2, Check } from "lucide-react";
import { useT, useLangue } from "@/i18n/FournisseurLangue";
import { urlOffre } from "@/lib/urlOffre";

/**
 * Partager une offre : la feuille de partage du téléphone (WhatsApp, message,
 * e-mail), sinon le lien copié. Le lien mène à la page de l'offre, lisible
 * sans compte, avec le nom de l'employeur et le poste dans l'adresse.
 */
export function BoutonPartagerOffre({ id, titre, entreprise, className, style }: { id: string; titre: string; entreprise: string; className?: string; style?: React.CSSProperties }) {
  const t = useT();
  const langue = useLangue();
  const [copie, setCopie] = useState(false);

  const partager = async () => {
    const chemin = urlOffre({ id, title: titre }, entreprise);
    const url = `${location.origin}${langue === "fr" ? "" : `/${langue}`}${chemin}`;
    if (navigator.share) {
      try { await navigator.share({ title: t("pageOffre.metaTitre", { titre, nom: entreprise }), url }); return; }
      catch (e) { if ((e as Error)?.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); setCopie(true); setTimeout(() => setCopie(false), 2000); } catch { /* presse-papiers refusé */ }
  };

  return (
    <button type="button" onClick={partager} className={className}
      aria-label={copie ? t("fiche.copie") : t("offres.partager", { titre })} title={copie ? t("fiche.copie") : t("fiche.partager")}
      style={{ background: "var(--surface2)", border: "1px solid var(--border2)", borderRadius: "50%", width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: copie ? "#10b981" : "var(--text-muted)", flexShrink: 0, ...style }}>
      {copie ? <Check size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />}
    </button>
  );
}
