/**
 * La revendication est-elle ouverte au public ? Activée par la variable
 * NEXT_PUBLIC_REVENDICATION_OUVERTE = 1 (espaces et retours à la ligne ignorés :
 * une valeur saisie en ligne de commande en garde souvent un).
 */
export const revendicationOuverte = (process.env.NEXT_PUBLIC_REVENDICATION_OUVERTE ?? "").trim() === "1";

/**
 * « Créer son entreprise » : NEXT_PUBLIC_CREATION_OUVERTE = 1. Activée sur
 * l'adresse d'essai seulement tant que Luc ne l'a pas validée.
 */
/** Accueil compact, à l'essai : NEXT_PUBLIC_ACCUEIL_COMPACT = 1 (adresse d'essai seulement). */
export const accueilCompact = (process.env.NEXT_PUBLIC_ACCUEIL_COMPACT ?? "").trim() === "1";

export const creationOuverte = revendicationOuverte && (process.env.NEXT_PUBLIC_CREATION_OUVERTE ?? "").trim() === "1";

/** Offres synchronisées depuis le site de l'employeur : OFFRES_SYNCHRO = 1 (adresse d'essai seulement). */
export const offresSynchro = (process.env.OFFRES_SYNCHRO ?? "").trim() === "1";

/**
 * Pro Max, candidatures reçues sur Workie : FERMÉ le 2026-12-24, décision de Luc.
 *
 * Transmettre des candidatures contre paiement est du placement privé soumis à
 * autorisation (art. 2 LSE, art. 1 et 3 OSE ; directives du SECO, 2.1.1 c et
 * 2.1.2.2), même automatique et même payé par l'entreprise seule. Amende
 * jusqu'à 100 000 CHF (art. 39 LSE). Ne rouvrir qu'avec l'autorisation du
 * canton : la variable NEXT_PUBLIC_CANDIDATURES_OUVERTES ne suffit plus.
 */
const AUTORISATION_DE_PLACEMENT: boolean = false;
export const candidaturesOuvertes = AUTORISATION_DE_PLACEMENT && (process.env.NEXT_PUBLIC_CANDIDATURES_OUVERTES ?? "").trim() === "1";

/**
 * « Publier vos propres offres » faisait partie de Pro : des annonces d'emploi
 * payées par l'employeur relèvent du même texte (directives 2.1.1.2). Pro ne
 * vend plus que la fiche, les photos, les statistiques et le badge. Les offres
 * reprises du site de l'employeur restent gratuites, pour toutes les fiches.
 */
export const publicationOffres = AUTORISATION_DE_PLACEMENT;
