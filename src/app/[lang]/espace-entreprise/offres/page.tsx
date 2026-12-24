import { notFound } from "next/navigation";
import { publicationOffres } from "@/lib/ouverture";
import { listerOffres } from "@/lib/actions/espaceEntreprise";
import { GestionOffres } from "./GestionOffres";
import { ficheGeree } from "@/lib/actions/espaceEntreprise";
import { entrepriseRecoit } from "@/lib/candidatures";

export default async function PageOffres() {
  if (!publicationOffres) notFound();
  const [offres, fiche] = await Promise.all([listerOffres(), ficheGeree()]);
  const recoit = await entrepriseRecoit(fiche?.id);
  // L'heure est lue côté serveur : un rendu ne doit pas dépendre de l'horloge du navigateur.
  return <GestionOffres offres={offres} maintenant={new Date().getTime()} recoit={recoit} />;
}
