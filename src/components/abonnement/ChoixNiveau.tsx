"use client";

import { useEffect } from "react";
import { useT } from "@/i18n/FournisseurLangue";
import { candidaturesOuvertes } from "@/lib/ouverture";
import { tarif, prixChf, type Formule, type Niveau } from "@/lib/tarifs";

/** Clé (stockage local) posée par la page des tarifs quand on y choisit Pro Max. */
export const CLE_NIVEAU = "workie_niveau";

/**
 * Pro ou Pro Max, au moment du paiement. Invisible là où les candidatures ne
 * sont pas ouvertes : Pro est alors la seule formule en vente.
 */
export function ChoixNiveau({ niveau, setNiveau, formule }: { niveau: Niveau; setNiveau: (n: Niveau) => void; formule: Formule }) {
  const t = useT();
  // Pro Max choisi sur la page des tarifs : il est déjà coché ici.
  useEffect(() => {
    if (!candidaturesOuvertes) return;
    try { if (localStorage.getItem(CLE_NIVEAU) === "pro_max") setNiveau("pro_max"); } catch { /* navigation privée */ }
  }, [setNiveau]);
  if (!candidaturesOuvertes) return null;
  const choisir = (n: Niveau) => {
    setNiveau(n);
    try { localStorage.setItem(CLE_NIVEAU, n); } catch { /* navigation privée */ }
  };
  const ligne = (n: Niveau) => t(formule === "annuel" ? "niveau.prixAn" : "niveau.prixMois", { prix: prixChf(tarif(n, formule).chf) });
  return (
    <div role="radiogroup" aria-label={t("niveau.titre")} className="cnv">
      {(["pro", "pro_max"] as Niveau[]).map(n => (
        <button key={n} type="button" role="radio" aria-checked={niveau === n} onClick={() => choisir(n)} className="cnv-choix">
          <strong>{t(n === "pro_max" ? "niveau.proMax" : "niveau.pro")}</strong>
          <span className="cnv-prix">{ligne(n)}</span>
          <span className="cnv-quoi">{t(n === "pro_max" ? "niveau.choixMax" : "niveau.choixPro")}</span>
        </button>
      ))}
      <style>{`
        .cnv { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        .cnv-choix { text-align: left; display: grid; gap: 3px; align-content: start; padding: 14px; min-height: 48px; border-radius: 13px; cursor: pointer; color: var(--text); font: inherit; border: 2px solid var(--border); background: var(--surface); }
        .cnv-choix[aria-checked="true"] { border-color: var(--brand); background: color-mix(in srgb, var(--brand) 7%, var(--surface)); }
        .cnv-choix strong { font-size: 15px; }
        .cnv-prix { font-size: 13px; font-weight: 650; }
        .cnv-quoi { font-size: 12.5px; color: var(--text-muted); line-height: 1.45; }
        @media (max-width: 420px) { .cnv { grid-template-columns: 1fr; } }
      `}</style>
    </div>
  );
}
