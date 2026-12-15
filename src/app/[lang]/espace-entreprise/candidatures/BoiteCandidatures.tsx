"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, Mail, Phone } from "lucide-react";
import { useT, useLangue } from "@/i18n/FournisseurLangue";
import { changerEtape, lienCv, type CandidatureEntreprise } from "@/lib/actions/candidatures";
import { ETAPES } from "@/lib/etapesCandidature";
import { PastilleEtape } from "@/components/candidatures/PastilleEtape";

export function BoiteCandidatures({ liste }: { liste: CandidatureEntreprise[] }) {
  const t = useT();
  const langue = useLangue();
  const router = useRouter();
  const [filtre, setFiltre] = useState("");
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  const offres = useMemo(() => {
    const m = new Map<string, { titre: string; n: number }>();
    for (const c of liste) if (c.offre) m.set(c.offre.id, { titre: c.offre.titre, n: (m.get(c.offre.id)?.n ?? 0) + 1 });
    return [...m.entries()].sort((a, b) => a[1].titre.localeCompare(b[1].titre));
  }, [liste]);
  const visibles = filtre ? liste.filter(c => c.offre?.id === filtre) : liste;

  if (liste.length === 0) {
    return <div className="bc-carte" style={{ padding: 28, textAlign: "center", color: "var(--text-muted)" }}>{t("cand.recuesVide")}<style>{STYLES}</style></div>;
  }

  const ouvrirCv = (id: string) => demarrer(async () => {
    setErreur(null);
    const r = await lienCv(id);
    if (r.url) { window.open(r.url, "_blank", "noopener"); router.refresh(); } else setErreur(r.error ?? null);
  });
  const etape = (id: string, e: string) => demarrer(async () => {
    setErreur(null);
    const r = await changerEtape(id, e);
    if (r.error) setErreur(r.error); else router.refresh();
  });
  const date = (d: string) => new Date(d).toLocaleDateString(langue === "de" ? "de-CH" : "fr-CH", { day: "numeric", month: "short", timeZone: "Europe/Zurich" });

  return (
    <div style={{ display: "grid", gap: 10 }}>
      {offres.length > 1 && (
        <select value={filtre} onChange={e => setFiltre(e.target.value)} aria-label={t("cand.toutes")} className="bc-filtre">
          <option value="">{t("cand.toutes")} ({liste.length})</option>
          {offres.map(([id, o]) => <option key={id} value={id}>{o.titre} ({o.n})</option>)}
        </select>
      )}
      {erreur && <p role="alert" style={{ color: "#ef4444", fontSize: 13.5, margin: 0 }}>{erreur}</p>}
      <div className="bc-carte">
        {visibles.map(c => (
          <div key={c.id} className="bc-ligne">
            <button type="button" className="bc-tete" onClick={() => setOuverte(o => o === c.id ? null : c.id)} aria-expanded={ouverte === c.id}>
              <span style={{ minWidth: 0, textAlign: "left" }}>
                <strong style={{ display: "block", fontSize: 15 }}>{c.prenom} {c.nom}</strong>
                <span style={{ display: "block", fontSize: 13, color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {c.offre?.titre ?? t("cand.offreRetiree")} · {date(c.cree_le)}
                </span>
              </span>
              <PastilleEtape etape={c.etape} />
            </button>
            {ouverte === c.id && (
              <div className="bc-detail">
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 18px", fontSize: 13.5 }}>
                  <a href={`mailto:${c.email}`} className="bc-contact"><Mail size={14} aria-hidden="true" /> {c.email}</a>
                  {c.telephone && <a href={`tel:${c.telephone.replace(/[^+0-9]/g, "")}`} className="bc-contact"><Phone size={14} aria-hidden="true" /> {c.telephone}</a>}
                </div>
                {c.message && (
                  <div>
                    <p style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", margin: "0 0 4px" }}>{t("cand.message")}</p>
                    <p style={{ fontSize: 14, lineHeight: 1.6, whiteSpace: "pre-line", margin: 0 }}>{c.message}</p>
                  </div>
                )}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                  <button type="button" className="btn btn-encre btn-sm" disabled={enCours} onClick={() => ouvrirCv(c.id)} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <FileText size={15} aria-hidden="true" /> {t("cand.ouvrirCv")}
                  </button>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--text-muted)" }}>
                    {t("cand.etape")}
                    <select value={c.etape} disabled={enCours} onChange={e => etape(c.id, e.target.value)} className="bc-filtre" style={{ width: "auto" }}>
                      {ETAPES.map(e => <option key={e} value={e}>{t(`cand.etape_${e}`)}</option>)}
                    </select>
                  </label>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
      <style>{STYLES}</style>
    </div>
  );
}

const STYLES = `
  .bc-carte { background: var(--surface); border: 1px solid var(--border); border-radius: 16px; overflow: hidden; }
  .bc-ligne + .bc-ligne { border-top: 1px solid var(--border); }
  .bc-tete { display: flex; width: 100%; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px; background: none; border: none; cursor: pointer; color: var(--text); font: inherit; min-height: 56px; }
  .bc-tete:hover { background: var(--surface2); }
  .bc-tete:focus-visible { outline: 2px solid var(--brand); outline-offset: -2px; }
  .bc-detail { display: grid; gap: 14px; padding: 4px 18px 18px; }
  .bc-contact { display: inline-flex; align-items: center; gap: 6px; color: var(--text); text-decoration: none; overflow-wrap: anywhere; }
  .bc-filtre { padding: 9px 12px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-size: 14px; width: 100%; max-width: 420px; }
`;
