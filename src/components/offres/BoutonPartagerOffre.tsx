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
/** Partage ou copie le lien de l'offre ; dit ce qui s'est passé. */
export async function partagerOffre({ id, titre, entreprise, langue, titrePartage }: { id: string; titre: string; entreprise: string; langue: string; titrePartage: string }): Promise<"partage" | "copie" | null> {
  const url = `${location.origin}${langue === "fr" ? "" : `/${langue}`}${urlOffre({ id, title: titre }, entreprise)}`;
  if (navigator.share) {
    try { await navigator.share({ title: titrePartage, url }); return "partage"; }
    catch (e) { if ((e as Error)?.name === "AbortError") return null; }
  }
  try { await navigator.clipboard.writeText(url); return "copie"; } catch { return null; }
}

export function BoutonPartagerOffre({ id, titre, entreprise, className, style }: { id: string; titre: string; entreprise: string; className?: string; style?: React.CSSProperties }) {
  const t = useT();
  const langue = useLangue();
  const [copie, setCopie] = useState(false);

  const partager = async () => {
    if (await partagerOffre({ id, titre, entreprise, langue, titrePartage: t("pageOffre.metaTitre", { titre, nom: entreprise }) }) === "copie") {
      setCopie(true); setTimeout(() => setCopie(false), 2000);
    }
  };

  return (
    <button type="button" onClick={partager} className={className}
      aria-label={copie ? t("fiche.copie") : t("offres.partager", { titre })} title={copie ? t("fiche.copie") : t("fiche.partager")}
      style={{ background: "var(--surface2)", border: "1px solid var(--border2)", borderRadius: "50%", width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: copie ? "#10b981" : "var(--text-muted)", flexShrink: 0, ...style }}>
      {copie ? <Check size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />}
    </button>
  );
}
