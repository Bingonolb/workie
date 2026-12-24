import { estOuverte, type Langue } from "@/i18n/config";

/**
 * La langue de l'adresse qu'on déclare aux moteurs pour une offre.
 *
 * Le texte d'une offre n'est jamais traduit : la page française et la page
 * allemande d'une même offre sont identiques à quelques boutons près. Déclarer
 * les deux doublait le nombre de pages à explorer (27 000 en attente chez
 * Google en décembre 2026). Une offre en allemand compte à son adresse
 * allemande, toutes les autres à l'adresse française.
 */
export function langueCanonique(langueOffre: string | null | undefined): Langue {
  return langueOffre === "de" && estOuverte("de") ? "de" : "fr";
}
