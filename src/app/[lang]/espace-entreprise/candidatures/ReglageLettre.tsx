"use client";

import { useState, useTransition } from "react";
import { useT } from "@/i18n/FournisseurLangue";
import { reglerLettre } from "@/lib/actions/candidatures";

/** L'entreprise choisit si la lettre de motivation est obligatoire. */
export function ReglageLettre({ initial }: { initial: boolean }) {
  const t = useT();
  const [requise, setRequise] = useState(initial);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const choisir = (v: boolean) => {
    if (v === requise || enCours) return;
    const avant = requise;
    setRequise(v); setErreur(null);
    demarrer(async () => {
      const r = await reglerLettre(v);
      if (r.error) { setRequise(avant); setErreur(r.error); }
    });
  };
  return (
    <div className="rl">
      <div className="rl-tete">
        <span className="rl-titre">{t("cand.lettreTitre")}</span>
        <div role="radiogroup" aria-label={t("cand.lettreTitre")} className="rl-bascule">
          {[false, true].map(v => (
            <button key={String(v)} type="button" role="radio" aria-checked={requise === v} onClick={() => choisir(v)} disabled={enCours}>
              {t(v ? "cand.lettreObligatoire" : "cand.lettreFacultative")}
            </button>
          ))}
        </div>
      </div>
      <p className="rl-aide">{t("cand.lettreAide")}</p>
      {erreur && <p role="alert" className="rl-erreur">{erreur}</p>}
      <style>{`
        .rl { display: grid; gap: 6px; padding: 14px 16px; border-radius: 14px; border: 1px solid var(--border); background: var(--surface); }
        .rl-tete { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
        .rl-titre { font-size: 15px; font-weight: 700; }
        .rl-bascule { display: inline-flex; padding: 3px; border-radius: 12px; background: var(--surface2, var(--bg)); border: 1px solid var(--border); }
        .rl-bascule button { min-height: 42px; padding: 0 14px; border: 0; border-radius: 9px; background: transparent; color: var(--text-muted); font: inherit; font-size: 14px; font-weight: 650; cursor: pointer; }
        .rl-bascule button[aria-checked="true"] { background: var(--surface); color: var(--text); box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
        .rl-aide { font-size: 12.5px; color: var(--text-muted); margin: 0; }
        .rl-erreur { font-size: 13px; color: #ef4444; margin: 0; }
      `}</style>
    </div>
  );
}
