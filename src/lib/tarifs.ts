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
 * Pro Max : tout Pro, plus les candidatures reçues et traitées sur Workie
 * (CV, lettres, suivi des candidats). 2026-12-16 : prix fixé à 49.90 CHF par
 * mois, et un mois offert à l'année comme pour Pro (11 × 49.90 = 548.90).
 */
export const PRO_MAX = {
  mensuel: { chf: 49.9, intervalle: "month" as const },
  annuel: { chf: 548.9, intervalle: "year" as const },
} as const;

export type Niveau = "pro" | "pro_max";

/** Le tarif d'un niveau, au mois ou à l'année. */
export function tarif(niveau: Niveau, f: Formule) {
  return niveau === "pro_max" ? PRO_MAX[f] : ABONNEMENT[f];
}

/** À l'essai, avec ABO_PRIX_TEST : les abonnements sont encaissés à prix réduit. Jamais en production. */
export function prixEnTest(): boolean {
  return process.env.VERCEL_ENV !== "production" && Number(process.env.ABO_PRIX_TEST) >= 1;
}

/**
 * Ce que Stripe encaisse, en centimes. À l'essai, ABO_PRIX_TEST est le prix
 * de Pro au mois, et les autres prix gardent leur rapport (Pro Max coûte
 * toujours plus, l'année toujours plus que le mois) : un passage à Pro Max se
 * teste comme il se passera en production.
 */
export function montantFacture(chf: number): number {
  if (!prixEnTest()) return Math.round(chf * 100);
  return Math.max(50, Math.round(Number(process.env.ABO_PRIX_TEST) * (chf / ABONNEMENT.mensuel.chf) * 100));
}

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
export function libellePrix(f: Formule, langue: "fr" | "de" = "fr", niveau: Niveau = "pro"): string {
  const p = prixChf(tarif(niveau, f).chf);
  if (langue === "de") return f === "annuel" ? `CHF ${p} pro Jahr` : `CHF ${p} pro Monat`;
  return f === "annuel" ? `${p} CHF par an` : `${p} CHF par mois`;
}
