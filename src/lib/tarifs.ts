/**
 * Les formules entreprise.
 *
 * 2026-12-14 : changement de stratégie décidé par Luc. Le prix d'entrée passe
 * de 129 CHF à 16.90 CHF par mois, et l'offre est présentée en trois niveaux :
 *
 * - Gratuit : la fiche telle qu'elle existe aujourd'hui pour toute entreprise
 *   (informations, offres d'emploi lues sur son site, présence dans Explorer).
 *   Rien à faire, rien à payer.
 * - Pro : la fiche entre les mains de l'entreprise (compte, gestion, photos,
 *   personnalisation, statistiques, tableau de bord, badge vérifié).
 * - Pro Max : les candidatures reçues et traitées sur Workie. Pas encore
 *   ouvert : présenté comme « bientôt », avec une liste d'intérêt.
 *
 * Prix de l'ancienne formule (avant le 2026-12-14) : 129 CHF par mois ou
 * 1 290 CHF par an.
 */
export const ABONNEMENT = {
  mensuel: { chf: 16.9, intervalle: "month" as const },
  // Un mois offert : 11 × 16.90 = 185.90 (décision de Luc, 2026-12-15 ; la
  // veille, 199 arrondi sans mois offert).
  annuel: { chf: 185.9, intervalle: "year" as const },
} as const;

export type Formule = keyof typeof ABONNEMENT;

/**
 * Un prix écrit à la suisse : « 16.90 », « 169 ». Jamais « 16,9 » : la
 * locale française des navigateurs met une virgule et tronque le zéro, alors
 * qu'un prix en francs s'écrit avec un point et deux décimales.
 */
export function prixChf(chf: number): string {
  const entier = Number.isInteger(chf);
  return chf.toLocaleString("de-CH", { minimumFractionDigits: entier ? 0 : 2, maximumFractionDigits: 2 });
}

/** « 16.90 CHF par mois » / « CHF 16.90 pro Monat ». */
export function libellePrix(f: Formule, langue: "fr" | "de" = "fr"): string {
  const p = prixChf(ABONNEMENT[f].chf);
  if (langue === "de") return f === "annuel" ? `CHF ${p} pro Jahr` : `CHF ${p} pro Monat`;
  return f === "annuel" ? `${p} CHF par an` : `${p} CHF par mois`;
}
