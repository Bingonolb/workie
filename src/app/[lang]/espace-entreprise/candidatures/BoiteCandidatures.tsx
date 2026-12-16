"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, Mail, Phone } from "lucide-react";
import { useT, useLangue } from "@/i18n/FournisseurLangue";
import { changerEtape, marquerOuverte, type CandidatureEntreprise } from "@/lib/actions/candidatures";
import { ETAPES } from "@/lib/etapesCandidature";
import { PastilleEtape } from "@/components/candidatures/PastilleEtape";

export function BoiteCandidatures({ liste }: { liste: CandidatureEntreprise[] }) {
  const t = useT();
  const langue = useLangue();
  const router = useRouter();
  const [filtre, setFiltre] = useState("");
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  // Le choix s'affiche tout de suite, sans revenir à l'ancienne valeur pendant l'enregistrement.
  const [choix, setChoix] = useState<Record<string, string>>({});
  const [enCours, demarrer] = useTransition();

  const offres = useMemo(() => {
    const m = new Map<string, { titre: string; n: number }>();
    // Une offre fermée ou supprimée garde son intitulé : ses candidatures restent triables.
    for (const c of liste) {
      const cle = c.offre?.id ?? `titre:${c.offreTitre ?? ""}`;
      m.set(cle, { titre: c.offreTitre ?? t("cand.offreRetiree"), n: (m.get(cle)?.n ?? 0) + 1 });
    }
    return [...m.entries()].sort((a, b) => a[1].titre.localeCompare(b[1].titre));
  }, [liste, t]);
  const visibles = filtre ? liste.filter(c => (c.offre?.id ?? `titre:${c.offreTitre ?? ""}`) === filtre) : liste;
  const nouvelles = visibles.filter(c => c.etape === "recue").length;

  if (liste.length === 0) {
    return <div className="bc-carte" style={{ padding: 28, textAlign: "center", color: "var(--text-muted)" }}>{t("cand.recuesVide")}<style>{STYLES}</style></div>;
  }

  // Ouvrir un document fait passer le dossier « en examen » : marqué au clic, la liste suit.
  const apresOuverture = (c: CandidatureEntreprise) => {
    if (c.etape !== "recue") return;
    setChoix(m => ({ ...m, [c.id]: "examen" }));
    void marquerOuverte(c.id).then(() => router.refresh());
  };
  const etape = (c: CandidatureEntreprise, e: string) => {
    // Un refus envoie un e-mail au candidat : on le confirme avant.
    if (e === "non_retenue" && !c.refusEnvoye && !window.confirm(t("cand.confirmerRefus", { prenom: c.prenom }))) return;
    setChoix(m => ({ ...m, [c.id]: e }));
    demarrer(async () => {
      setErreur(null); setInfo(null);
      const r = await changerEtape(c.id, e);
      if (r.error) { setErreur(r.error); setChoix(m => { const n = { ...m }; delete n[c.id]; return n; }); return; }
      if (e === "non_retenue" && !c.refusEnvoye) setInfo(t("cand.refusEnvoye", { prenom: c.prenom }));
      router.refresh();
    });
  };
  const date = (d: string) => new Date(d).toLocaleDateString(langue === "de" ? "de-CH" : "fr-CH", { day: "numeric", month: "short", timeZone: "Europe/Zurich" });

  return (
    <div style={{ display: "grid", gap: 10 }}>
      {nouvelles > 0 && <p style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: "var(--brand)" }}>{nouvelles > 1 ? t("cand.nouvelles", { n: nouvelles }) : t("cand.nouvelle")}</p>}
      {offres.length > 1 && (
        <select value={filtre} onChange={e => setFiltre(e.target.value)} aria-label={t("cand.toutes")} className="bc-filtre">
          <option value="">{t("cand.toutes")} ({liste.length})</option>
          {offres.map(([id, o]) => <option key={id} value={id}>{o.titre} ({o.n})</option>)}
        </select>
      )}
      {erreur && <p role="alert" style={{ color: "#ef4444", fontSize: 13.5, margin: 0 }}>{erreur}</p>}
      {info && <p role="status" style={{ color: "var(--text-muted)", fontSize: 13.5, margin: 0 }}>{info}</p>}
      <div className="bc-carte">
        {visibles.map(c => (
          <div key={c.id} className={(choix[c.id] ?? c.etape) === "recue" ? "bc-ligne bc-nouvelle" : "bc-ligne"}>
            <button type="button" className="bc-tete" onClick={() => setOuverte(o => o === c.id ? null : c.id)} aria-expanded={ouverte === c.id}>
              <span style={{ minWidth: 0, textAlign: "left" }}>
                <strong style={{ display: "block", fontSize: 15 }}>{c.prenom} {c.nom}</strong>
                <span style={{ display: "block", fontSize: 13, color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {c.offreTitre ?? t("cand.offreRetiree")} · {date(c.cree_le)}
                </span>
              </span>
              <PastilleEtape etape={(choix[c.id] ?? c.etape) as CandidatureEntreprise["etape"]} />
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
                  <a href={`/api/cv/${c.id}`} target="_blank" rel="noopener noreferrer" onClick={() => apresOuverture(c)} className="btn btn-encre btn-sm bc-doc" style={{ display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}>
                    <FileText size={15} aria-hidden="true" /> {t("cand.ouvrirCv")}
                  </a>
                  {c.lettre_nom && (
                    <a href={`/api/cv/${c.id}?doc=lettre`} target="_blank" rel="noopener noreferrer" onClick={() => apresOuverture(c)} className="btn btn-clair btn-sm bc-doc" style={{ display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}>
                      <FileText size={15} aria-hidden="true" /> {t("cand.ouvrirLettre")}
                    </a>
                  )}
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--text-muted)" }}>
                    {t("cand.etape")}
                    <select value={choix[c.id] ?? c.etape} disabled={enCours} onChange={e => etape(c, e.target.value)} className="bc-filtre" style={{ width: "auto" }}>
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
  .bc-nouvelle .bc-tete strong::before { content: ""; display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--brand); margin-right: 8px; vertical-align: 2px; }
  .bc-tete { display: flex; width: 100%; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px; background: none; border: none; cursor: pointer; color: var(--text); font: inherit; min-height: 56px; }
  .bc-tete:hover { background: var(--surface2); }
  .bc-tete:focus-visible { outline: 2px solid var(--brand); outline-offset: -2px; }
  .bc-detail { display: grid; gap: 14px; padding: 4px 18px 18px; }
  .bc-contact { display: inline-flex; align-items: center; gap: 6px; min-height: 48px; color: var(--text); text-decoration: none; overflow-wrap: anywhere; }
  .bc-doc { min-height: 48px; }
  .bc-filtre { min-height: 48px; padding: 9px 12px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-size: 14px; width: 100%; max-width: 420px; }
`;
