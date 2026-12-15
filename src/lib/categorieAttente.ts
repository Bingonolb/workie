import { getSecteursEnLigne } from "@/lib/secteursEnLigne";
import { ficheTestVisible } from "@/lib/fichesTest";

/**
 * La catégorie pas encore publiée sur le site, ou null. Une fiche n'y est
 * visible de personne : on accepte la demande, mais on n'encaisse rien avant
 * que la catégorie ouvre. Personne ne paie une fiche invisible.
 */
export async function categorieEnAttente(secteur: string | null | undefined, slug?: string | null): Promise<string | null> {
  if (!secteur || ficheTestVisible(slug)) return null;
  return (await getSecteursEnLigne()).includes(secteur) ? null : secteur;
}
