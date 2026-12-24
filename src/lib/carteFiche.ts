import { VERSION_CARTE } from "@/lib/versionCarte";

/**
 * L'adresse de la carte d'une fiche (photo, nom, ville, nombre d'offres).
 *
 * La version change avec la fiche : les messageries gardent un aperçu en
 * mémoire par adresse, et une carte périmée resterait affichée. Une seule
 * fonction pour la page et le plan du site : deux adresses pour la même image
 * en feraient deux images aux yeux de Google.
 */
export function carteFiche(base: string, c: { id: string; name: string; cover_url?: string | null; city?: string | null; subsector?: string | null }, langue: string): string {
  let h = 5381;
  for (const x of `${c.cover_url ?? ""}|${c.name}|${c.city ?? ""}|${c.subsector ?? ""}`) h = ((h * 33) ^ x.charCodeAt(0)) >>> 0;
  return `${base}/api/og/fiche/${c.id}?l=${langue}&v=${h.toString(36)}${VERSION_CARTE}`;
}
