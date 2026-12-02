import { useEffect, useState, type RefObject } from "react";

/**
 * Placement des publicités dans une grille de cartes (entreprises ou offres).
 *
 * Deux règles :
 *  - une publicité par bloc de rangées (trois rangées sur ordinateur, huit
 *    cartes sur téléphone), dans la dernière rangée du bloc, à une colonne
 *    qui change d'un bloc à l'autre : elle ne tombe pas toujours au même
 *    endroit ;
 *  - tant qu'il reste des cartes à charger, la grille s'arrête sur une rangée
 *    pleine. Les cartes en trop attendent le lot suivant au lieu de laisser
 *    un trou en bas de page.
 */
export type Case<T, P> = { type: "carte"; carte: T; index: number } | { type: "pub"; pub: P; bloc: number };

/** Une publicité toutes les CARTES_PAR_PUB cartes environ, sur tous les écrans. */
export const CARTES_PAR_PUB = 60;

export function rangeesParPub(colonnes: number): number {
  return Math.max(1, Math.round(CARTES_PAR_PUB / Math.max(1, colonnes)));
}

/**
 * `aPartirDe` : aucune publicité avant cette case. Sert quand les annonces
 * arrivent après l'affichage de la grille : elles ne s'insèrent jamais dans
 * ce qui est déjà à l'écran (tout serait décalé), seulement plus loin.
 */
export function placerPubs<T, P>(cartes: T[], pubs: P[], colonnes: number, plusAVenir: boolean, decalage = 0, aPartirDe = 0): Case<T, P>[] {
  const cols = Math.max(1, colonnes);
  const parBloc = cols * rangeesParPub(cols);
  const cases: Case<T, P>[] = [];
  let i = 0;
  let bloc = 0;
  while (i < cartes.length) {
    // Position de la publicité dans ce bloc : sa dernière rangée, colonne
    // tournante.
    const debutBloc = cases.length;
    const candidate = parBloc - cols + ((bloc + decalage) % cols);
    const posPub = pubs.length && debutBloc + candidate >= aPartirDe ? candidate : -1;
    for (let c = 0; c < parBloc && i < cartes.length; c++) {
      if (c === posPub) cases.push({ type: "pub", pub: pubs[(bloc + decalage) % pubs.length], bloc });
      else { cases.push({ type: "carte", carte: cartes[i], index: i }); i++; }
    }
    bloc++;
  }
  // Une publicité ne termine jamais la liste toute seule.
  while (cases.length && cases[cases.length - 1].type === "pub") cases.pop();
  if (plusAVenir) {
    // Rangée pleine : on retire les dernières cartes (elles reviennent avec
    // le lot suivant) ; une publicité ne reste jamais en dernière case.
    while (cases.length > cols && (cases.length % cols !== 0 || cases[cases.length - 1].type === "pub")) cases.pop();
  }
  return cases;
}

/** Nombre de colonnes réellement affichées par une grille CSS. */
export function useColonnes(grille: RefObject<HTMLElement | null>, parDefaut = 3): number {
  const [cols, setCols] = useState(parDefaut);
  useEffect(() => {
    const el = grille.current;
    if (!el) return;
    const lire = () => {
      const n = getComputedStyle(el).gridTemplateColumns.split(" ").filter(Boolean).length;
      if (n > 0) setCols(n);
    };
    lire();
    const ro = new ResizeObserver(lire);
    ro.observe(el);
    return () => ro.disconnect();
  }, [grille]);
  return cols;
}
