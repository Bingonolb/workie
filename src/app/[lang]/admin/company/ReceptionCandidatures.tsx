"use client";

import { useState, useTransition } from "react";
import { basculerReception } from "@/lib/actions/candidatures";

/** Admin : la fiche reçoit-elle les candidatures sur Workie ? (entreprises pilotes Pro Max) */
export function ReceptionCandidatures({ companyId, ouverte, paye = false }: { companyId: string; ouverte: boolean; paye?: boolean }) {
  const [actif, setActif] = useState(ouverte);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const basculer = () => demarrer(async () => {
    setErreur(null);
    const r = await basculerReception(companyId, !actif);
    if (r.error) setErreur(r.error); else setActif(!actif);
  });
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap", padding: "16px 20px", borderRadius: 16, border: "1px solid var(--border)", background: "var(--surface)", marginBottom: 16 }}>
      <div style={{ minWidth: 0, flex: "1 1 260px" }}>
        <p style={{ fontWeight: 750, fontSize: 14.5, margin: 0 }}>{paye ? "Candidatures sur Workie (Pro Max payé)" : "Candidatures sur Workie (pilote Pro Max)"}</p>
        <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "3px 0 0", lineHeight: 1.5 }}>
          {paye ? "L'entreprise paie Pro Max : la réception suit son abonnement, elle ne se ferme pas d'ici." : actif ? "Ses offres affichent « Postuler sur Workie », et l'onglet Candidatures est ouvert dans son espace." : "Ses offres renvoient vers son propre site."}
        </p>
        {erreur && <p role="alert" style={{ color: "#ef4444", fontSize: 13, margin: "6px 0 0" }}>{erreur}</p>}
      </div>
      {!paye && <button type="button" role="switch" aria-checked={actif} disabled={enCours} onClick={basculer} className={actif ? "btn btn-encre btn-sm" : "btn btn-clair btn-sm"}>
        {actif ? "Activé" : "Activer"}
      </button>}
    </div>
  );
}
