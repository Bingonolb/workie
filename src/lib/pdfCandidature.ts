
/**
 * Les règles d'un PDF de candidature (CV ou lettre).
 *
 * L'extension et le type annoncés par le navigateur se falsifient : seul le
 * contenu fait foi. Un vrai PDF commence par « %PDF- ». On refuse aussi ce
 * qu'un CV n'a aucune raison de contenir et qui sert à piéger le lecteur :
 * du JavaScript, l'ouverture d'un programme, des fichiers glissés dedans, des
 * formulaires XFA. Le contrôle lit les marques en clair ; un fichier qui les
 * cacherait dans un flux compressé reste servi sans aucun droit d'exécution
 * : la route /api/cv l'envoie en isolement complet (CSP « sandbox ») et en
 * téléchargement, jamais comme une page de workie.ch.
 */
export const MAX_PDF = 5 * 1024 * 1024;

// Des marques lues dans les dictionnaires seulement, et dans leur contexte :
// « /JS » suivi d'un texte ou d'une référence, « /S /JavaScript ». Les flux
// (images, polices compressées) sont retirés avant la recherche : leurs
// octets quasi aléatoires y faisaient apparaître « /JS » par hasard, et un CV
// sur trois de 5 Mo aurait été refusé à tort.
const ACTIFS = [/\/S\s*\/JavaScript\b/, /\/JS\s*[(<\[0-9]/, /\/JavaScript\s*<</, /\/S\s*\/Launch\b/, /\/EmbeddedFiles\s*[<0-9]/, /\/Type\s*\/EmbeddedFile\b/, /\/RichMedia\w*\s*[<0-9]/, /\/XFA\s*[\[<0-9]/, /\/S\s*\/SubmitForm\b/, /\/S\s*\/ImportData\b/];

export type ErreurPdf = "vide" | "taille" | "format" | "actif";

export async function lirePdf(fichier: FormDataEntryValue | null): Promise<{ octets: Uint8Array; nom: string; taille: number } | { erreur: ErreurPdf } | null> {
  if (!(fichier instanceof File) || fichier.size === 0) return null;
  if (fichier.size > MAX_PDF) return { erreur: "taille" };
  const octets = new Uint8Array(await fichier.arrayBuffer());
  if (!estPdf(octets)) return { erreur: "format" };
  // Les noms PDF s'écrivent aussi en hexadécimal (« /J#61vaScript ») : on les
  // ramène à leur forme lisible avant de chercher.
  const brut = Buffer.from(octets).toString("latin1");
  const texte = brut.replace(/stream\r?\n[\s\S]*?endstream/g, " ").replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  if (ACTIFS.some(r => r.test(texte))) return { erreur: "actif" };
  // Un fichier à la fois PDF et page web (« polyglotte ») n'est pas un CV.
  // Cherché dans les 4 premiers Ko et hors des flux : c'est là qu'un navigateur
  // le lirait comme une page.
  if (/<\s*(script|html|body|iframe)\b/i.test(brut.slice(0, 4096)) || /<\s*(script|html|iframe)\b/i.test(texte)) return { erreur: "actif" };
  const nom = (fichier.name || "document.pdf").replace(/[^\p{L}\p{N} ._()-]/gu, "_").slice(0, 120);
  return { octets, nom: /\.pdf$/i.test(nom) ? nom : `${nom}.pdf`, taille: fichier.size };
}

/** Un PDF commence par « %PDF- », éventuellement après quelques octets (tolérés jusqu'à 1 Ko par les lecteurs, pas par nous). */
export function estPdf(o: Uint8Array): boolean {
  return o.length > 8 && o[0] === 0x25 && o[1] === 0x50 && o[2] === 0x44 && o[3] === 0x46 && o[4] === 0x2d;
}
