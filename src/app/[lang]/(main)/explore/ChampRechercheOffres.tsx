"use client";

import { useEffect, useRef, useState } from "react";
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
  // Propositions : des métiers quand le champ est vide, la fin du mot en
  // cours de frappe sinon (mots réellement présents dans les offres).
  const [ouvert, setOuvert] = useState(false);
  const [mots, setMots] = useState<{ mot: string; n: number }[]>([]);
  const boite = useRef<HTMLDivElement>(null);
  const dernier = saisie.split(/\s+/).at(-1) ?? "";
  useEffect(() => {
    if (dernier.length < 2) { setMots([]); return; }
    const c = new AbortController();
    const m = setTimeout(() => {
      fetch(`/api/offres/suggestions?q=${encodeURIComponent(dernier)}`, { signal: c.signal })
        .then(r => r.json()).then(d => setMots(d.mots ?? [])).catch(() => {});
    }, 120);
    return () => { clearTimeout(m); c.abort(); };
  }, [dernier]);
  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: PointerEvent) => { if (!boite.current?.contains(e.target as Node)) setOuvert(false); };
    document.addEventListener("pointerdown", dehors);
    return () => document.removeEventListener("pointerdown", dehors);
  }, [ouvert]);
  const choisir = (texte: string) => { setSaisie(texte); onQ(texte); setOuvert(false); };
  const completer = (mot: string) => choisir([...saisie.split(/\s+/).slice(0, -1), mot].join(" ").trim());
  const metiers = saisie.trim() ? [] : t("recherche.metiers").split(",");
  const propositions = saisie.trim() ? mots.filter(m => m.mot.toLowerCase() !== dernier.toLowerCase()) : [];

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
        .recherche-offres-boite { position: relative; }
        .recherche-offres-props { position: absolute; top: calc(100% + 6px); left: 0; right: 0; z-index: 30; background: var(--surface); border: 1px solid var(--border2); border-radius: 14px; box-shadow: 0 12px 32px rgba(0,0,0,.14); padding: 6px; }
        .recherche-offres-props button.ligne { width: 100%; height: auto; min-height: 44px; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 0 12px; border-radius: 10px; background: none; color: var(--text); font: inherit; font-size: 15px; text-align: left; }
        .recherche-offres-props button.ligne small { color: var(--text-muted); font-size: 12.5px; }
        .recherche-offres-props button.ligne:hover, .recherche-offres-props button.ligne:focus-visible { background: var(--surface2); }
        .recherche-offres-props .titre { font-size: 12.5px; font-weight: 700; color: var(--text-muted); padding: 6px 8px 8px; }
        .recherche-offres-props .puces { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 6px 6px; }
        .recherche-offres-props .puces button { width: auto; height: 36px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border2); background: var(--surface); color: var(--text); font: inherit; font-size: 14px; font-weight: 600; }
        .recherche-offres-compris { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin: 10px 2px 0; font-size: 13.5px; color: var(--text-muted); line-height: 1.45; }
      `}</style>;
  // Le champ de recherche, présent dans tous les états (même sans résultat :
  // c'est là qu'on corrige sa recherche).
  return (
    <>{styles}
    <div className="recherche-offres">
      <div className="recherche-offres-boite" ref={boite}>
      <div className="recherche-offres-champ">
        <Search size={18} aria-hidden="true" />
        <input
          type="text"
          inputMode="search"
          value={saisie}
          onChange={e => { setSaisie(e.target.value); setOuvert(true); }}
          onFocus={() => setOuvert(true)}
          onKeyDown={e => { if (e.key === "Escape") setOuvert(false); if (e.key === "Enter") { onQ(saisie); setOuvert(false); (e.target as HTMLInputElement).blur(); } }}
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
      {ouvert && (metiers.length > 0 || propositions.length > 0) && (
        <div className="recherche-offres-props">
          {metiers.length > 0 && <>
            <p className="titre">{t("recherche.populaires")}</p>
            <div className="puces">{metiers.map(m => <button key={m} type="button" onClick={() => choisir(m)}>{m}</button>)}</div>
          </>}
          {propositions.map(p => (
            <button key={p.mot} type="button" className="ligne" onClick={() => completer(p.mot)}>
              <span>{[...saisie.split(/\s+/).slice(0, -1), p.mot].join(" ")}</span>
              <small>{t("offres.nbOffres", { n: p.n })}</small>
            </button>
          ))}
        </div>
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
