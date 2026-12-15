/** Les étapes d'une candidature, dans l'ordre où elle avance. Sans dépendance serveur : lisible côté client. */
export const ETAPES = ["recue", "examen", "entretien", "retenue", "non_retenue"] as const;
export type Etape = (typeof ETAPES)[number];
