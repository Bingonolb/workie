import { carteApercu } from "@/lib/carteApercu";

/**
 * Aperçu du site (accueil, Explorer, classement…). L'ancienne image, fixe,
 * annonçait « 1000 entreprises suisses » : un chiffre qui n'était plus vrai.
 * Ici, aucun chiffre ne vieillit : la promesse, sur la photo de l'accueil.
 */
export const runtime = "nodejs";

const PHOTO = "https://images.pexels.com/photos/3184465/pexels-photo-3184465.jpeg?auto=compress&cs=tinysrgb&w=1880";

export async function GET(req: Request) {
  const de = new URL(req.url).searchParams.get("l") === "de";
  return carteApercu({
    photoUrl: PHOTO,
    titre: de ? "Jobsuche wird spannend." : "Chercher du travail devient passionnant.",
    ligne: de ? "Schweizer Arbeitgeber und ihre offiziellen Stellenangebote" : "Les employeurs suisses et leurs offres d'emploi officielles",
  });
}
