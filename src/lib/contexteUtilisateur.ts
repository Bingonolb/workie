"use client";

/**
 * Le contexte du visiteur (/api/user/context), demandé une seule fois quand
 * plusieurs composants le veulent au même moment : la barre de navigation et
 * Explorer l'appelaient chacun, soit deux à trois requêtes identiques à chaque
 * chargement.
 *
 * Seule la requête en cours est partagée. Rien n'est gardé une fois la réponse
 * arrivée : la mémoire liée au compte reste celle de cacheSession, avec ses
 * contrôles (CLAUDE.md, cloisonnement des comptes).
 */
let enCours: Promise<unknown> | null = null;

export function lireContexteUtilisateur<T = unknown>(): Promise<T> {
  if (!enCours) {
    enCours = fetch("/api/user/context", { cache: "no-store" })
      .then(r => r.json())
      .finally(() => { enCours = null; });
  }
  return enCours as Promise<T>;
}
