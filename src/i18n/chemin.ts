/**
 * L'adresse sans préfixe de langue : « /fr/ranking », « /de/ranking » et
 * « /ranking » donnent tous « /ranking ».
 *
 * Le serveur voit l'adresse interne, préfixe compris (les pages françaises
 * passent par /fr sans que le visiteur le voie) ; le navigateur voit
 * l'adresse affichée. Comparer l'une ou l'autre telle quelle rendait la barre
 * de navigation différente des deux côtés : React levait l'erreur 418 et
 * redessinait toute la page, sur chaque page de l'application.
 */
export function cheminSansLangue(chemin: string | null | undefined): string {
  return (chemin ?? "").replace(/^\/(fr|de|en|it)(?=\/|$)/, "") || "/";
}
