import { revalidatePath } from "next/cache";
import { OUVERTES } from "@/i18n/config";

/**
 * Invalide une page dans toutes les langues ouvertes.
 *
 * Les pages vivent sous /<langue>/… (le middleware y sert chaque adresse) :
 * `revalidatePath("/explore")` ne toucherait plus aucune version en cache.
 *
 *  - un modèle avec son type (« /entreprise/[slug] », "page") : toutes les
 *    pages de ce modèle, toutes langues ;
 *  - un chemin concret (« /explore », « /company/123 ») : sa version dans
 *    chaque langue.
 */
// Pages rangées dans le groupe de routes (main) : un modèle doit le nommer,
// car Next bâtit l'étiquette de cache depuis le chemin du fichier, groupe
// compris. Sans lui, « /emploi/offre/[cle] » n'invalidait rien.
const GROUPE_MAIN = new Set(["company", "emploi", "entreprise", "explore", "favorites", "mes-candidatures", "notifications", "postuler", "profile", "ranking"]);

export function revaliderPage(chemin: string, type?: "page" | "layout"): void {
  const suite = chemin === "/" ? "" : chemin;
  if (type) {
    const premier = suite.split("/")[1] ?? "";
    revalidatePath(`/[lang]${GROUPE_MAIN.has(premier) ? "/(main)" : ""}${suite}`, type);
    return;
  }
  for (const lang of OUVERTES) revalidatePath(`/${lang}${suite}`);
}
