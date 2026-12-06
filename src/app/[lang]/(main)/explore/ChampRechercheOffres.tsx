"use client";

import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { useT } from "@/i18n/FournisseurLangue";

export type Compris = { equivalences: { mot: string; corrige?: string; traduit: boolean }[]; compris: string[] } | null;

/**
 * Le champ de recherche des offres, le même dans la liste et dans le swipe.
 * Ce qui est tapé s'affiche aussitôt ; la recherche part après une courte
 * pause dans la frappe, pas à chaque lettre.
 */
export function ChampRechercheOffres({ q, onQ, compris = null }: { q: string; onQ: (q: string) => void; compris?: Compris }) {
  const t = useT();
  const [saisie, setSaisie] = useState(q);
  // Recherche changée d'ailleurs (loupe, métier proposé) : le champ la reprend.
  // Sans cela, la frappe d'avant revenait 350 ms plus tard et écrasait la
  // nouvelle recherche.
  const [qPrecedent, setQPrecedent] = useState(q);
  if (q !== qPrecedent) {
    setQPrecedent(q);
    setSaisie(q);
  }
  useEffect(() => {
    if (saisie === q) return;
    const minuteur = setTimeout(() => onQ(saisie), 350);
    return () => clearTimeout(minuteur);
  }, [saisie, q, onQ]);
  const styles = <style>{`
        .recherche-offres { margin: 0 0 16px; }
        .recherche-offres-champ { display: flex; align-items: center; gap: 10px; height: 52px; padding: 0 8px 0 16px; border-radius: 14px; background: var(--surface); border: 1px solid var(--border2); color: var(--text-muted); transition: border-color .15s, box-shadow .15s; }
        .recherche-offres-champ:focus-within { border-color: var(--brand); box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 18%, transparent); }
        .recherche-offres-champ input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: transparent; color: var(--text); font: inherit; font-size: 16px; }
        .recherche-offres-champ input::-webkit-search-cancel-button { display: none; }
        /* La règle globale des champs (bordure et halo violets au focus) dessinait
           un second cadre à l'intérieur de la boîte : c'est la boîte qui s'allume. */
        /* Sélecteur volontairement plus précis que la règle globale
           « input:not(…):not(…):not(…):focus » : à !important égal, c'est la
           plus précise qui gagne, et la globale gardait son halo de 3 px. */
        .recherche-offres .recherche-offres-champ input:not([type="checkbox"]):not([type="radio"]):not([type="range"]),
        .recherche-offres .recherche-offres-champ input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):focus,
        .recherche-offres .recherche-offres-champ input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):focus-visible {
          border: 0 !important; box-shadow: none !important; outline: none !important; padding: 0; border-radius: 0; -webkit-appearance: none; appearance: none;
          /* En mode sombre, le navigateur peignait son propre fond de champ :
             un second rectangle, plus clair, dans la boîte. */
          background: transparent !important; background-color: transparent !important; }
        .recherche-offres-champ input:-webkit-autofill { -webkit-box-shadow: 0 0 0 40px var(--surface) inset !important; -webkit-text-fill-color: var(--text); }
        .recherche-offres-champ button { flex: none; width: 40px; height: 40px; border-radius: 10px; border: 0; background: var(--surface2); color: var(--text-muted); display: grid; place-items: center; cursor: pointer; }
        .recherche-offres-compris { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin: 10px 2px 0; font-size: 13.5px; color: var(--text-muted); line-height: 1.45; }
      `}</style>;
  // Le champ de recherche, présent dans tous les états (même sans résultat :
  // c'est là qu'on corrige sa recherche).
  return (
    <>{styles}
    <div className="recherche-offres">
      <div className="recherche-offres-champ">
        <Search size={18} aria-hidden="true" />
        <input
          type="text"
          inputMode="search"
          value={saisie}
          onChange={e => setSaisie(e.target.value)}
          placeholder={t("offres.placeholder")}
          aria-label={t("offres.rechercheAria")}
          enterKeyHint="search"
          autoComplete="off"
        />
        {saisie && (
          <button type="button" onClick={() => { setSaisie(""); onQ(""); }} aria-label={t("offres.effacerRecherche")}>
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {/* Ce que la recherche a compris : la personne voit que « vendeur »
          cherche aussi « Verkauf » et « Sales », et que « 80% » filtre le taux. */}
      {compris && (compris.compris.length > 0 || compris.equivalences.length > 0) && (
        <p className="recherche-offres-compris">
          {compris.compris.map(c => <span key={c} className="carte-offre-pastille">{c}</span>)}
          {compris.equivalences.map(e => (
            <span key={e.mot}>
              {e.corrige ? <>{t("offres.comprisComme", { mot: e.mot, corrige: e.corrige })}{e.traduit ? ", " : ""}</> : null}
              {e.traduit ? (e.corrige ? t("offres.traduitApres") : t("offres.traduit", { mot: e.mot })) : null}
            </span>
          ))}
        </p>
      )}
    </div>
    </>
  );
}
