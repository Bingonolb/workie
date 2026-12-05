import { slugifier } from "@/lib/pagesEmploi";
import { RE_UUID } from "@/lib/urlFiche";

/**
 * L'adresse publique d'une offre : /emploi/offre/omega-horloger-rhabilleur-<id>.
 * Le nom de l'employeur et l'intitulé du poste dans l'adresse, c'est ce que
 * tapent les gens (« omega horloger emploi ») et ce qu'ils lisent avant de
 * cliquer. L'identifiant à la fin seul fait foi : un titre modifié par
 * l'employeur ne casse pas les liens déjà partagés.
 */
export function urlOffre(o: { id: string; title: string }, entreprise: string): string {
  const mots = slugifier(`${entreprise} ${o.title}`).split("-").filter(Boolean).slice(0, 12).join("-");
  return `/emploi/offre/${mots ? `${mots}-` : ""}${o.id}`;
}

/** L'identifiant contenu dans la fin d'une adresse d'offre, ou null. */
export function idDOffre(cle: string): string | null {
  const id = cle.slice(-36);
  return RE_UUID.test(id) ? id.toLowerCase() : null;
}
