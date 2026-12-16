"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Eye } from "lucide-react";
import { useT, useLangue } from "@/i18n/FournisseurLangue";
import { retirerCandidature, type CandidatureCandidat } from "@/lib/actions/candidatures";
import { oublier, oublierPersistant, CLE_PROFIL } from "@/lib/cacheSession";
import { urlOffre } from "@/lib/urlOffre";

const SIX_MOIS_MS = 183 * 24 * 3600 * 1000;
const RANG: Record<string, number> = { recue: 0, examen: 1, entretien: 2, retenue: 3, non_retenue: 3 };

/** Où en est le dossier, en quatre temps : envoyé, lu, entretien, réponse. */
function Suivi({ etape, lu }: { etape: string; lu: boolean }) {
  const t = useT();
  // Un dossier ouvert par l'entreprise est au moins « en examen ».
  const rang = Math.max(RANG[etape] ?? 0, lu ? 1 : 0);
  const pas = [t("cand.suivi_recue"), t("cand.suivi_examen"), t("cand.suivi_entretien"), t("cand.suivi_fin")];
  return (
    <ol className="mc-suivi" aria-label={t(`cand.etape_${etape}` as "cand.etape_recue")}>
      {pas.map((p, i) => (
        <li key={p} className={i < rang ? "fait" : i === rang ? "actuel" : ""} aria-current={i === rang ? "step" : undefined}>
          <span className="mc-point">{i < rang || (i === rang && rang === 3) ? <Check size={11} strokeWidth={3} aria-hidden="true" /> : null}</span>
          <span className="mc-pas">{p}</span>
        </li>
      ))}
    </ol>
  );
}

export function ListeMesCandidatures({ liste }: { liste: CandidatureCandidat[] }) {
  const t = useT();
  const langue = useLangue();
  const router = useRouter();
  const [confirmer, setConfirmer] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const date = (d: string | number) => new Date(d).toLocaleDateString(langue === "de" ? "de-CH" : "fr-CH", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Zurich" });

  if (liste.length === 0) {
    return (
      <div className="mc-carte" style={{ textAlign: "center", padding: 32 }}>
        <p style={{ color: "var(--text-muted)", margin: "0 0 14px" }}>{t("cand.vide")}</p>
        <Link href="/emploi" className="btn btn-encre">{t("cand.videLien")}</Link>
        <style>{STYLES}</style>
      </div>
    );
  }

  const retirer = (id: string) => demarrer(async () => {
    setErreur(null);
    const r = await retirerCandidature(id);
    if (r.error) setErreur(r.error); else { setConfirmer(null); oublier(CLE_PROFIL); oublierPersistant(CLE_PROFIL); router.refresh(); }
  });

  return (
    <div style={{ display: "grid", gap: 12 }}>
      {erreur && <p role="alert" style={{ color: "#ef4444", fontSize: 13.5, margin: 0 }}>{erreur}</p>}
      {liste.map(c => (
        <article key={c.id} className="mc-carte">
          <div>
            <div style={{ minWidth: 0 }}>
              <p className="mc-entreprise">
                {c.entreprise?.slug ? <Link href={`/entreprise/${c.entreprise.slug}`}>{c.entreprise.nom}</Link> : c.entreprise?.nom}
              </p>
              {c.offre && c.entreprise
                ? <Link href={urlOffre({ id: c.offre.id, title: c.offre.titre }, c.entreprise.nom)} className="mc-poste">{c.offre.titre}</Link>
                : <span className="mc-poste">{c.offreTitre ?? t("cand.offreRetiree")}{c.offreTitre && <small> · {t("cand.offreFermee")}</small>}</span>}
              <p className="mc-meta">{t("cand.envoyee", { date: date(c.cree_le) })}</p>
            </div>
          </div>

          <Suivi etape={c.etape} lu={!!c.lu_le} />

          {c.etape === "retenue" && <p className="mc-fin ok">{t("cand.finRetenue")}</p>}
          {c.etape === "non_retenue" && <p className="mc-fin">{t("cand.finNonRetenue")}</p>}
          {c.etape !== "retenue" && c.etape !== "non_retenue" && (
            <p className="mc-meta" style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Eye size={14} aria-hidden="true" /> {c.lu_le ? t("cand.luLe", { date: date(c.lu_le) }) : t("cand.pasLu")}
            </p>
          )}

          {confirmer === c.id ? (
            <div className="mc-confirmer" role="alert">
              <span>{t("cand.retirerConfirmer")}</span>
              <span style={{ display: "flex", gap: 8 }}>
                <button type="button" className="btn btn-encre" disabled={enCours} onClick={() => retirer(c.id)}>{t("cand.oui")}</button>
                <button type="button" className="btn btn-fantome" onClick={() => setConfirmer(null)}>{t("cand.non")}</button>
              </span>
            </div>
          ) : (
            <div className="mc-actions">
              <a href={`/api/cv/${c.id}`} target="_blank" rel="noopener noreferrer" className="mc-lien">{t("cand.voirCv")}</a>
              {c.lettre_nom && <a href={`/api/cv/${c.id}?doc=lettre`} target="_blank" rel="noopener noreferrer" className="mc-lien">{t("cand.voirLettre")}</a>}
              <button type="button" className="mc-lien" onClick={() => setConfirmer(c.id)}>{t("cand.retirer")}</button>
              <span className="mc-efface">{t("cand.efface", { date: date(new Date(c.cree_le).getTime() + SIX_MOIS_MS) })}</span>
            </div>
          )}
        </article>
      ))}
      <style>{STYLES}</style>
    </div>
  );
}

const STYLES = `
  .mc-carte { background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 16px 18px; display: grid; gap: 12px; }
  .mc-entreprise { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); margin: 0 0 3px; }
  .mc-entreprise a { color: inherit; text-decoration: none; }
  .mc-entreprise a:hover { color: var(--text); }
  .mc-poste { display: block; font-size: 16px; font-weight: 750; color: var(--text); text-decoration: none; overflow-wrap: anywhere; }
  .mc-poste small { font-weight: 500; color: var(--text-muted); font-size: 13px; }
  .mc-meta { font-size: 13px; color: var(--text-muted); margin: 4px 0 0; }
  .mc-suivi { list-style: none; display: grid; grid-template-columns: repeat(4, 1fr); margin: 2px 0 0; padding: 0; }
  .mc-suivi li { position: relative; display: grid; justify-items: center; gap: 6px; text-align: center; }
  .mc-suivi li + li::before { content: ""; position: absolute; top: 8px; right: 50%; width: 100%; height: 2px; background: var(--border); z-index: 0; }
  .mc-suivi li.fait + li::before, .mc-suivi li.fait + li.actuel::before { background: var(--brand); }
  .mc-point { position: relative; z-index: 1; width: 18px; height: 18px; border-radius: 50%; border: 2px solid var(--border2); background: var(--surface); display: grid; place-items: center; color: #fff; box-sizing: border-box; }
  .mc-suivi li.fait .mc-point { background: var(--brand); border-color: var(--brand); }
  .mc-suivi li.actuel .mc-point { border-color: var(--brand); box-shadow: 0 0 0 4px color-mix(in srgb, var(--brand) 18%, transparent); }
  .mc-suivi li.actuel:last-child .mc-point { background: var(--brand); }
  .mc-pas { font-size: 11.5px; color: var(--text-muted); line-height: 1.25; }
  .mc-suivi li.actuel .mc-pas { color: var(--text); font-weight: 700; }
  .mc-fin { font-size: 13.5px; line-height: 1.55; margin: 0; padding: 10px 12px; border-radius: 10px; background: var(--surface2); color: var(--text-muted); }
  .mc-fin.ok { color: var(--text); background: color-mix(in srgb, #10b981 12%, var(--surface)); }
  .mc-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; font-size: 13.5px; }
  .mc-lien { display: inline-flex; align-items: center; min-height: 48px; min-width: 48px; background: none; border: none; padding: 0; color: var(--text-muted); text-decoration: underline; cursor: pointer; font: inherit; }
  .mc-lien:hover { color: var(--text); }
  .mc-efface { margin-left: auto; font-size: 12px; color: var(--text-muted); }
  .mc-confirmer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 12px; border-radius: 12px; background: var(--surface2); font-size: 13.5px; }
  @media (max-width: 480px) { .mc-efface { margin-left: 0; flex-basis: 100%; } }
`;
