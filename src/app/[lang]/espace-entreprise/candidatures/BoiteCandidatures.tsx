"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, Mail, Phone, Search } from "lucide-react";
import { useT, useLangue } from "@/i18n/FournisseurLangue";
import { changerEtape, marquerOuverte, enregistrerNote, type CandidatureEntreprise } from "@/lib/actions/candidatures";
import { ETAPES } from "@/lib/etapesCandidature";
import { PastilleEtape } from "@/components/candidatures/PastilleEtape";

export function BoiteCandidatures({ liste, lectureSeule = false }: { liste: CandidatureEntreprise[] | null; lectureSeule?: boolean }) {
  const t = useT();
  const langue = useLangue();
  const router = useRouter();
  const [filtre, setFiltre] = useState("");
  const [filtreEtape, setFiltreEtape] = useState("");
  const [recherche, setRecherche] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [noteOk, setNoteOk] = useState<string | null>(null);
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  // Le choix s'affiche tout de suite, sans revenir à l'ancienne valeur pendant l'enregistrement.
  const [choix, setChoix] = useState<Record<string, string>>({});
  // Une transition par geste : enregistrer une note ne bloque pas les étapes.
  const [enCours, demarrer] = useTransition();
  const [noteEnCours, demarrerNote] = useTransition();
  const dossiers = liste ?? [];

  const offres = useMemo(() => {
    const m = new Map<string, { titre: string; n: number }>();
    // Une offre fermée ou supprimée garde son intitulé : ses candidatures restent triables.
    for (const c of dossiers) {
      const cle = c.offre?.id ?? `titre:${c.offreTitre ?? ""}`;
      m.set(cle, { titre: c.offreTitre ?? t("cand.offreRetiree"), n: (m.get(cle)?.n ?? 0) + 1 });
    }
    return [...m.entries()].sort((a, b) => a[1].titre.localeCompare(b[1].titre));
  }, [dossiers, t]);
  const etapeDe = (c: CandidatureEntreprise) => choix[c.id] ?? c.etape;
  const parOffre = filtre ? dossiers.filter(c => (c.offre?.id ?? `titre:${c.offreTitre ?? ""}`) === filtre) : dossiers;
  const nouvelles = parOffre.filter(c => etapeDe(c) === "recue").length;
  // Comptes par étape sur l'offre choisie : le filtre ne montre que ce qui existe.
  const comptes = ETAPES.map(e => [e, parOffre.filter(c => etapeDe(c) === e).length] as const).filter(([, n]) => n > 0);
  const terme = recherche.trim().toLocaleLowerCase();
  const visibles = parOffre
    .filter(c => !filtreEtape || etapeDe(c) === filtreEtape)
    .filter(c => !terme || `${c.prenom} ${c.nom} ${c.email ?? ""}`.toLocaleLowerCase().includes(terme));
  const oublier = (m: Record<string, string>, id: string) => { const n = { ...m }; delete n[id]; return n; };
  const sauverNote = (c: CandidatureEntreprise) => demarrerNote(async () => {
    setErreur(null); setNoteOk(null);
    const r = await enregistrerNote(c.id, notes[c.id] ?? c.note ?? "");
    if (r.error) { setErreur(r.error); return; }
    setNoteOk(c.id);
    // La note relue du serveur prend le relais : une autre personne de
    // l'équipe qui la réécrit sera vue au prochain rafraîchissement.
    setNotes(m => oublier(m, c.id));
    router.refresh();
  });

  if (liste === null) {
    return <div role="alert" className="bc-carte" style={{ padding: 28, textAlign: "center", color: "var(--text-muted)" }}>{t("cand.recuesErreur")}<style>{STYLES}</style></div>;
  }
  if (dossiers.length === 0) {
    return <div className="bc-carte" style={{ padding: 28, textAlign: "center", color: "var(--text-muted)", lineHeight: 1.6 }}>{t("cand.recuesVide")}<style>{STYLES}</style></div>;
  }

  // Ouvrir un document fait passer le dossier « en examen » : marqué au clic, la liste suit.
  const apresOuverture = (c: CandidatureEntreprise) => {
    if (lectureSeule || c.etape !== "recue") return;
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
      if (r.error) { setErreur(r.error); setChoix(m => oublier(m, c.id)); return; }
      if (e === "non_retenue" && !c.refusEnvoye) setInfo(t("cand.refusEnvoye", { prenom: c.prenom }));
      router.refresh();
      // L'étape relue du serveur prend le relais (une autre personne de
      // l'équipe a pu la changer depuis).
      setChoix(m => oublier(m, c.id));
    });
  };
  // L'année quand elle n'est pas l'année en cours : les dossiers vivent six mois.
  const date = (d: string) => new Date(d).toLocaleDateString(langue === "de" ? "de-CH" : "fr-CH", { day: "numeric", month: "short", ...(new Date(d).getFullYear() !== new Date().getFullYear() ? { year: "numeric" as const } : {}), timeZone: "Europe/Zurich" });

  return (
    <div style={{ display: "grid", gap: 10 }}>
      {nouvelles > 0 && <p style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: "var(--brand)" }}>{nouvelles > 1 ? t("cand.nouvelles", { n: nouvelles }) : t("cand.nouvelle")}</p>}
      {offres.length > 1 && (
        <select value={filtre} onChange={e => setFiltre(e.target.value)} aria-label={t("cand.toutes")} className="bc-filtre">
          <option value="">{t("cand.toutes")} ({dossiers.length})</option>
          {offres.map(([id, o]) => <option key={id} value={id}>{o.titre} ({o.n})</option>)}
        </select>
      )}
      {comptes.length > 1 && (
        <div className="bc-etapes" role="group" aria-label={t("cand.filtreEtape")}>
          <button type="button" aria-pressed={!filtreEtape} onClick={() => setFiltreEtape("")}>{t("cand.toutesEtapes")} <span>{parOffre.length}</span></button>
          {comptes.map(([e, n]) => (
            <button key={e} type="button" aria-pressed={filtreEtape === e} onClick={() => setFiltreEtape(f => f === e ? "" : e)}>{t(`cand.etape_${e}`)} <span>{n}</span></button>
          ))}
        </div>
      )}
      {lectureSeule && <p style={{ margin: 0, fontSize: 13, color: "var(--text-muted)" }}>{t("cand.adminMasque")}</p>}
      {dossiers.length > 8 && (
        <label className="bc-recherche">
          <Search size={16} aria-hidden="true" />
          <input type="search" value={recherche} onChange={e => setRecherche(e.target.value)} placeholder={t("cand.chercher")} aria-label={t("cand.chercher")} />
        </label>
      )}
      {erreur && <p role="alert" style={{ color: "#ef4444", fontSize: 13.5, margin: 0 }}>{erreur}</p>}
      {info && <p role="status" style={{ color: "var(--text-muted)", fontSize: 13.5, margin: 0 }}>{info}</p>}
      {visibles.length === 0 && <div className="bc-carte" style={{ padding: 22, textAlign: "center", color: "var(--text-muted)", fontSize: 14 }}>{t("cand.aucunResultat")}</div>}
      {visibles.length > 0 && <div className="bc-carte">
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
                {c.email && <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 18px", fontSize: 13.5 }}>
                  <a href={`mailto:${encodeURIComponent(c.email).replace("%40", "@")}?subject=${encodeURIComponent(t("cand.sujetReponse", { poste: c.offreTitre ?? "" }))}`} className="bc-contact" aria-label={`${t("cand.repondre")}${langue === "de" ? ":" : " :"} ${c.email}`}><Mail size={14} aria-hidden="true" /> {c.email}</a>
                  {c.telephone && <a href={`tel:${c.telephone.replace(/[^+0-9]/g, "")}`} className="bc-contact"><Phone size={14} aria-hidden="true" /> {c.telephone}</a>}
                </div>}
                {c.message && (
                  <div>
                    <p style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", margin: "0 0 4px" }}>{t("cand.message")}</p>
                    <p style={{ fontSize: 14, lineHeight: 1.6, whiteSpace: "pre-line", margin: 0 }}>{c.message}</p>
                  </div>
                )}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                  {!lectureSeule && <>
                  <a href={`/api/cv/${c.id}`} target="_blank" rel="noopener noreferrer" onClick={() => apresOuverture(c)} className="btn btn-encre btn-sm bc-doc" style={{ display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}>
                    <FileText size={15} aria-hidden="true" /> {t("cand.ouvrirCv")}
                  </a>
                  {c.lettre_nom && (
                    <a href={`/api/cv/${c.id}?doc=lettre`} target="_blank" rel="noopener noreferrer" onClick={() => apresOuverture(c)} className="btn btn-clair btn-sm bc-doc" style={{ display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}>
                      <FileText size={15} aria-hidden="true" /> {t("cand.ouvrirLettre")}
                    </a>
                  )}
                  </>}
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--text-muted)" }}>
                    {t("cand.etape")}
                    <select value={choix[c.id] ?? c.etape} disabled={enCours || lectureSeule} onChange={e => etape(c, e.target.value)} className="bc-filtre" style={{ width: "auto" }}>
                      {ETAPES.map(e => <option key={e} value={e}>{t(`cand.etape_${e}`)}</option>)}
                    </select>
                  </label>
                </div>
                {!lectureSeule && (
                  <div className="bc-note">
                    <label htmlFor={`note-${c.id}`}>{t("cand.note")} <small>{t("cand.noteAide")}</small></label>
                    <textarea id={`note-${c.id}`} rows={3} maxLength={2000}
                      value={notes[c.id] ?? c.note ?? ""} onChange={e => { setNoteOk(null); setNotes(m => ({ ...m, [c.id]: e.target.value })); }} />
                    {notes[c.id] !== undefined && notes[c.id].trim() !== (c.note ?? "") && (
                      <button type="button" className="btn btn-clair btn-sm bc-doc" disabled={noteEnCours} onClick={() => sauverNote(c)}>{t("cand.noteEnregistrer")}</button>
                    )}
                    {noteOk === c.id && <p role="status" style={{ fontSize: 13, color: "var(--text-muted)", margin: 0 }}>{t("cand.noteOk")}</p>}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>}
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
  .bc-etapes { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; }
  .bc-etapes::-webkit-scrollbar { display: none; }
  .bc-etapes button { flex: none; min-height: 48px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-size: 13.5px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 7px; }
  .bc-etapes button span { font-size: 12px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .bc-etapes button[aria-pressed="true"] { background: var(--encre); color: var(--encre-texte); border-color: var(--encre); }
  .bc-etapes button[aria-pressed="true"] span { color: inherit; opacity: .75; }
  .bc-recherche { display: flex; align-items: center; gap: 8px; max-width: 420px; min-height: 48px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface); color: var(--text-muted); }
  .bc-recherche input { flex: 1; min-width: 0; border: 0; background: transparent; color: var(--text); font: inherit; font-size: 16px; outline: none; }
  .bc-note { display: grid; gap: 6px; }
  .bc-note label { font-size: 12px; font-weight: 700; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em; }
  .bc-note label small { text-transform: none; letter-spacing: 0; font-weight: 400; margin-left: 6px; }
  .bc-note textarea { font: inherit; font-size: 15px; line-height: 1.5; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface2); color: var(--text); width: 100%; box-sizing: border-box; resize: vertical; }
  .bc-note .bc-doc { justify-self: start; }
  .bc-filtre { min-height: 48px; padding: 9px 12px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-size: 14px; width: 100%; max-width: 420px; }
`;
