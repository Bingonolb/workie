/**
 * Numéro d'identification des entreprises suisses (IDE, « UID » en allemand) :
 * CHE-123.456.789. Toute entreprise inscrite au registre du commerce ou à la
 * TVA en a un, public, vérifiable sur uid.admin.ch.
 *
 * Le dernier chiffre est une clé de contrôle (modulo 11, poids 5 4 3 2 7 6 5 4) :
 * une faute de frappe se voit tout de suite, sans rien interroger.
 */

const POIDS = [5, 4, 3, 2, 7, 6, 5, 4];

/** « che 116.281.710 », « CHE116281710 »… → « CHE-116.281.710 », ou null si invalide. */
export function normaliserIde(saisie: string): string | null {
  // Le suffixe TVA / MWST / IVA que l'on recopie souvent avec le numéro est ignoré.
  const s = String(saisie ?? "").toUpperCase().trim().replace(/\s*(MWST|TVA|IVA|HR|RC)$/, "").replace(/^CHE/, "");
  if (/[^\d\s.\-]/.test(s)) return null;
  const chiffres = s.replace(/\D/g, "");
  if (chiffres.length !== 9) return null;
  const somme = POIDS.reduce((s, p, i) => s + p * Number(chiffres[i]), 0);
  const cle = (11 - (somme % 11)) % 11;
  if (cle === 10 || cle !== Number(chiffres[8])) return null;
  return `CHE-${chiffres.slice(0, 3)}.${chiffres.slice(3, 6)}.${chiffres.slice(6)}`;
}

/** La fiche officielle au registre IDE de la Confédération. */
export const lienRegistreIde = (ide: string) => `https://www.uid.admin.ch/Detail.aspx?uid_id=${ide.replace(/[^A-Z0-9]/gi, "")}`;

/** Recherche par nom au registre du commerce (Zefix). */
export const lienZefix = (nom: string) => `https://www.zefix.ch/fr/search/entity/list?name=${encodeURIComponent(nom)}&searchType=exact`;
