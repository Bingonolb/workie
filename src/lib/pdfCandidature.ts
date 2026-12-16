
import { inflateSync } from "node:zlib";

/**
 * Les règles d'un PDF de candidature (CV ou lettre).
 *
 * L'extension et le type annoncés par le navigateur se falsifient : seul le
 * contenu fait foi. Un vrai PDF commence par « %PDF- ». On refuse aussi ce
 * qu'un CV n'a aucune raison de contenir et qui sert à piéger le lecteur :
 * du JavaScript, des actions automatiques à l'ouverture, l'ouverture d'un
 * programme ou d'un autre fichier, des fichiers glissés dedans, des
 * formulaires XFA.
 *
 * Le contrôle lit les dictionnaires du fichier, y compris ceux rangés dans
 * des flux d'objets compressés (/ObjStm), et sous deux lectures : avec et sans
 * les commentaires PDF, pour qu'un commentaire ne puisse ni couper une marque
 * (« /S%x⏎/JavaScript ») ni déguiser du texte en flux (« %stream … %endstream »).
 * En plus, la route /api/cv sert chaque document isolé (CSP « sandbox »),
 * jamais comme une page de workie.ch.
 */
export const MAX_PDF = 4 * 1024 * 1024;
/**
 * CV et lettre ensemble : une fonction Vercel refuse toute requête de plus de
 * 4,5 Mo avant même que le code ne démarre. On garde de la marge pour le reste
 * du formulaire.
 */
export const MAX_ENVOI = 4 * 1024 * 1024;

// Des marques lues dans les dictionnaires seulement, et dans leur contexte :
// « /JS » suivi d'un texte ou d'une référence, « /S /JavaScript ». Les flux
// (images, polices compressées) sont retirés avant la recherche : leurs
// octets quasi aléatoires y faisaient apparaître « /JS » par hasard, et un CV
// sur trois de 5 Mo aurait été refusé à tort.
const ACTIFS = [
  /\/S\s*\/JavaScript\b/, /\/JS\s*[(<\[0-9]/, /\/JavaScript\s*<</, /\/S\s*\/Launch\b/,
  /\/S\s*\/GoToR\b/, /\/S\s*\/GoToE\b/, /\/AA\s*<</, /\/AA\s+\d+\s+\d+\s+R/,
  /\/OpenAction\s*<<[^>]*\/URI\b/, /\/EmbeddedFiles\s*[<0-9]/, /\/Type\s*\/EmbeddedFile\b/,
  /\/RichMedia\w*\s*[<0-9]/, /\/XFA\s*[\[<0-9]/, /\/S\s*\/SubmitForm\b/, /\/S\s*\/ImportData\b/,
];

/** Un flux d'objets décompressé ne dépasse pas ceci : au-delà, c'est une bombe. */
const MAX_DECOMPRESSE = 20 * 1024 * 1024;

// Un vrai flux suit la fin d'un dictionnaire (« >> stream »).
const FLUX = />>\s*stream\r?\n[\s\S]*?endstream/g;
const lisible = (x: string) => x.replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
const sansCommentaires = (x: string) => x.replace(/%[^\r\n]*/g, " ");

/** Le texte des dictionnaires, sous les deux lectures. */
function lectures(brut: string): string[] {
  return [brut.replace(FLUX, ">> "), sansCommentaires(brut).replace(FLUX, ">> ")].map(lisible);
}

/** Le contenu des flux d'objets (/ObjStm) compressés, ou null si l'un est illisible. */
function fluxObjets(brut: string): string[] | null {
  const textes: string[] = [];
  const re = /(?<!end)stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(brut))) {
    const avant = brut.slice(Math.max(0, m.index - 2000), m.index);
    const dict = avant.slice(avant.lastIndexOf(" obj") + 1);
    if (!/\/Type\s*\/ObjStm\b/.test(lisible(dict))) continue;
    const fin = brut.indexOf("endstream", re.lastIndex);
    if (fin < 0) return null;
    const donnees = Buffer.from(brut.slice(re.lastIndex, fin), "latin1");
    if (!/\/FlateDecode\b/.test(lisible(dict))) { textes.push(donnees.toString("latin1")); continue; }
    try {
      textes.push(inflateSync(donnees, { maxOutputLength: MAX_DECOMPRESSE, finishFlush: 2 /* Z_SYNC_FLUSH : tolère la fin d'un flux */ }).toString("latin1"));
    } catch {
      return null;
    }
    re.lastIndex = fin;
  }
  return textes;
}

export type ErreurPdf = "vide" | "taille" | "format" | "actif";

export async function lirePdf(fichier: FormDataEntryValue | null): Promise<{ octets: Uint8Array; nom: string; taille: number } | { erreur: ErreurPdf } | null> {
  if (!(fichier instanceof File) || fichier.size === 0) return null;
  if (fichier.size > MAX_PDF) return { erreur: "taille" };
  const octets = new Uint8Array(await fichier.arrayBuffer());
  if (!estPdf(octets)) return { erreur: "format" };
  const brut = Buffer.from(octets).toString("latin1");
  const objets = fluxObjets(brut);
  if (!objets) return { erreur: "format" };
  const textes = [...lectures(brut), ...objets.flatMap(o => [lisible(o), lisible(sansCommentaires(o))])];
  if (textes.some(texte => ACTIFS.some(r => r.test(texte)))) return { erreur: "actif" };
  // Un fichier à la fois PDF et page web (« polyglotte ») n'est pas un CV.
  // Cherché dans les 4 premiers Ko et hors des flux : c'est là qu'un navigateur
  // le lirait comme une page.
  if (/<\s*(script|html|body|iframe)\b/i.test(brut.slice(0, 4096)) || textes.slice(0, 2).some(t => /<\s*(script|html|iframe)\b/i.test(t))) return { erreur: "actif" };
  const nom = (fichier.name || "document.pdf").replace(/[^\p{L}\p{N} ._()-]/gu, "_").slice(0, 120);
  return { octets, nom: /\.pdf$/i.test(nom) ? nom : `${nom}.pdf`, taille: fichier.size };
}

/** Un PDF commence par « %PDF- », éventuellement après quelques octets (tolérés jusqu'à 1 Ko par les lecteurs, pas par nous). */
export function estPdf(o: Uint8Array): boolean {
  return o.length > 8 && o[0] === 0x25 && o[1] === 0x50 && o[2] === 0x44 && o[3] === 0x46 && o[4] === 0x2d;
}
