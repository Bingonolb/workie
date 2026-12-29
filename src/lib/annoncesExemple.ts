import type { AnnonceApercu, CarteApercu, EntrepriseApercu } from "@/components/ApercuSwipe";

/**
 * Cinq annonces d'exemple, pour montrer aux annonceurs comment une annonce se
 * glisse entre les fiches.
 *
 * Chacune répond à une décision qu'on prend en même temps qu'un changement
 * de poste : se former, apprendre une langue, déménager, préparer un
 * entretien, ou s'assurer. Aucun annonceur n'est nommé, et aucune ne propose un
 * poste : Workie ne vend pas d'annonces d'emploi (LSE).
 */
const photo = (id: number) =>
  `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=940`;

export const ANNONCES_EXEMPLE: AnnonceApercu[] = [
  {
    type: "annonce", id: "exemple-langue",
    titre: "L'allemand qu'il vous faut pour ce poste",
    texte: "Cours du soir à Genève et Lausanne. Niveau B2 en 6 mois.",
    cta: "Voir les cours", image: photo(4778611), ciblage: "Genève · Vaud",
  },
  {
    type: "annonce", id: "exemple-assurance",
    titre: "Nouveau poste, nouvelle assurance ?",
    texte: "Comparez vos couvertures en 10 minutes, avec un conseiller.",
    cta: "Prendre rendez-vous", image: photo(3183150), ciblage: "Vaud",
  },
  {
    type: "annonce", id: "exemple-logement",
    titre: "Un appartement près de votre futur travail",
    texte: "Des logements à louer dans toute la Suisse romande.",
    cta: "Voir les logements", image: photo(1571460), ciblage: "Suisse romande",
  },
  {
    type: "annonce", id: "exemple-formation",
    titre: "Un master en gardant votre poste",
    texte: "Cours le soir et le samedi, à Zurich et à Lausanne.",
    cta: "Voir le programme", image: photo(267885), ciblage: "Zurich · Vaud",
  },
  {
    type: "annonce", id: "exemple-entretien",
    titre: "Votre entretien, préparé en 1 heure",
    texte: "Un coach en ligne, le jour qui vous arrange.",
    cta: "Réserver", image: photo(5905709), ciblage: "Toute la Suisse",
  },
];

/** Les mêmes annonces, en allemand. Mêmes identifiants, mêmes images. */
const TEXTES_DE: Record<string, Pick<AnnonceApercu, "titre" | "texte" | "cta" | "ciblage">> = {
  "exemple-langue": { titre: "Das Deutsch, das Sie für diese Stelle brauchen", texte: "Abendkurse in Genf und Lausanne. Niveau B2 in 6 Monaten.", cta: "Kurse ansehen", ciblage: "Genf · Waadt" },
  "exemple-assurance": { titre: "Neue Stelle, neue Versicherung?", texte: "Vergleichen Sie Ihren Schutz in 10 Minuten, mit Beratung.", cta: "Termin buchen", ciblage: "Waadt" },
  "exemple-logement": { titre: "Eine Wohnung nahe Ihrer künftigen Arbeit", texte: "Mietwohnungen in der ganzen Westschweiz.", cta: "Wohnungen ansehen", ciblage: "Westschweiz" },
  "exemple-formation": { titre: "Ein Master neben dem Job", texte: "Unterricht am Abend und am Samstag, in Zürich und Lausanne.", cta: "Programm ansehen", ciblage: "Zürich · Waadt" },
  "exemple-entretien": { titre: "Ihr Vorstellungsgespräch, in 1 Stunde vorbereitet", texte: "Ein Online-Coach, an dem Tag, der Ihnen passt.", cta: "Buchen", ciblage: "Ganze Schweiz" },
};

/** Une entreprise, une annonce, une entreprise : cinq de chaque. */
export function melangerAvecAnnonces(entreprises: EntrepriseApercu[], langue: string = "fr"): CarteApercu[] {
  const annonces = langue === "de" ? ANNONCES_EXEMPLE.map(a => ({ ...a, ...(TEXTES_DE[a.id] ?? {}) })) : ANNONCES_EXEMPLE;
  const cartes: CarteApercu[] = [];
  for (let i = 0; i < annonces.length; i++) {
    if (entreprises[i]) cartes.push(entreprises[i]);
    cartes.push(annonces[i]);
  }
  return cartes;
}
