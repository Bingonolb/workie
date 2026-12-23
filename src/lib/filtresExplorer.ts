"use client";

/**
 * Les derniers réglages d'Explorer (filtres, recherche, entreprises en tag,
 * Entreprises ou Offres), gardés le temps de la visite.
 *
 * Les menus menaient à « /explore » tout court : passer par ses favoris ou son
 * profil puis revenir effaçait chaque filtre, et basculer d'Explorer à Swipe
 * aussi. L'adresse reste la seule source de vérité de la page ; on retient ici
 * la dernière, et les menus y ramènent.
 *
 * Par onglet, et jamais au-delà : rouvrir le site demain repart sans filtre
 * oublié. Rien de personnel, mais la déconnexion l'efface quand même.
 */
const CLE = "workie_filtres_explorer";
const PARAMETRES = ["vue", "q", "entreprise", "sector", "canton", "langue", "contrat", "metier", "sort"];
let memoire: string | null = null;

function lire(): string {
  if (memoire !== null) return memoire;
  try { memoire = sessionStorage.getItem(CLE) ?? ""; } catch { memoire = ""; }
  return memoire;
}

/** Appelé par Explorer à chaque changement de réglage. */
export function noterFiltres(p: URLSearchParams): void {
  const garde = new URLSearchParams();
  for (const k of PARAMETRES) { const v = p.get(k); if (v) garde.set(k, v); }
  memoire = garde.toString();
  try { if (memoire) sessionStorage.setItem(CLE, memoire); else sessionStorage.removeItem(CLE); } catch { /* le temps de la page */ }
}

export function oublierFiltres(): void {
  memoire = null;
  try { sessionStorage.removeItem(CLE); } catch { /* sans conséquence */ }
}

/** L'adresse d'Explorer ou du Swipe, avec les réglages en cours. `liste` impose Entreprises ou Offres. */
export function lienExplorer(vue: "grid" | "swipe" = "grid", liste?: "entreprises" | "offres"): string {
  const p = new URLSearchParams(lire());
  if (liste === "offres") p.set("vue", "offres"); else if (liste === "entreprises") p.delete("vue");
  if (vue === "swipe") p.set("view", "swipe");
  const qs = p.toString().replace(/%2C/g, ",");
  return `/explore${qs ? `?${qs}` : ""}`;
}
