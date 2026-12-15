"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useT, useLangue } from "@/i18n/FournisseurLangue";
import { lienCv, retirerCandidature, type CandidatureCandidat } from "@/lib/actions/candidatures";
import { urlOffre } from "@/lib/urlOffre";
import { PastilleEtape } from "@/components/candidatures/PastilleEtape";

export function ListeMesCandidatures({ liste }: { liste: CandidatureCandidat[] }) {
  const t = useT();
  const langue = useLangue();
  const router = useRouter();
  const [confirmer, setConfirmer] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  if (liste.length === 0) {
    return (
      <div className="mc-carte" style={{ textAlign: "center", padding: 32 }}>
        <p style={{ color: "var(--text-muted)", margin: "0 0 14px" }}>{t("cand.vide")}</p>
        <Link href="/explore" className="btn btn-encre">{t("cand.videLien")}</Link>
        <style>{STYLES}</style>
      </div>
    );
  }

  const ouvrirCv = (id: string) => demarrer(async () => {
    setErreur(null);
    const r = await lienCv(id);
    if (r.url) window.open(r.url, "_blank", "noopener"); else setErreur(r.error ?? null);
  });
  const retirer = (id: string) => demarrer(async () => {
    setErreur(null);
    const r = await retirerCandidature(id);
    if (r.error) setErreur(r.error); else { setConfirmer(null); router.refresh(); }
  });

  return (
    <div style={{ display: "grid", gap: 10 }}>
      {erreur && <p role="alert" style={{ color: "#ef4444", fontSize: 13.5, margin: 0 }}>{erreur}</p>}
      {liste.map(c => (
        <div key={c.id} className="mc-carte">
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
            <div style={{ minWidth: 0 }}>
              <p style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)", margin: "0 0 3px" }}>{c.entreprise?.nom}</p>
              {c.offre && c.entreprise
                ? <Link href={urlOffre({ id: c.offre.id, title: c.offre.titre }, c.entreprise.nom)} style={{ fontSize: 16, fontWeight: 750, color: "var(--text)", textDecoration: "none" }}>{c.offre.titre}</Link>
                : <span style={{ fontSize: 16, fontWeight: 750 }}>{t("cand.offreRetiree")}</span>}
              <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "4px 0 0" }}>
                {t("cand.envoyee", { date: new Date(c.cree_le).toLocaleDateString(langue === "de" ? "de-CH" : "fr-CH", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Zurich" }) })}
              </p>
            </div>
            <PastilleEtape etape={c.etape} />
          </div>
          {confirmer === c.id ? (
            <div className="mc-confirmer" role="alert">
              <span>{t("cand.retirerConfirmer")}</span>
              <span style={{ display: "flex", gap: 8 }}>
                <button type="button" className="btn btn-encre btn-sm" disabled={enCours} onClick={() => retirer(c.id)}>{t("cand.oui")}</button>
                <button type="button" className="btn btn-fantome btn-sm" onClick={() => setConfirmer(null)}>{t("cand.non")}</button>
              </span>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 16, marginTop: 12, fontSize: 13.5 }}>
              <button type="button" className="mc-lien" disabled={enCours} onClick={() => ouvrirCv(c.id)}>{t("cand.voirCv")}</button>
              <button type="button" className="mc-lien" onClick={() => setConfirmer(c.id)}>{t("cand.retirer")}</button>
            </div>
          )}
        </div>
      ))}
      <style>{STYLES}</style>
    </div>
  );
}

const STYLES = `
  .mc-carte { background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 16px 18px; }
  .mc-lien { background: none; border: none; padding: 6px 0; color: var(--text-muted); text-decoration: underline; cursor: pointer; font: inherit; }
  .mc-lien:hover { color: var(--text); }
  .mc-confirmer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-top: 12px; padding: 12px; border-radius: 12px; background: var(--surface2); font-size: 13.5px; }
`;
