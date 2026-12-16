import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { candidaturesOuvertes } from "@/lib/ouverture";
import { statsProMax } from "@/lib/actions/candidatures";
import { TableauProMax } from "./TableauProMax";

export const metadata: Metadata = { title: "Pro Max · Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * Les entreprises Pro Max : celles qui reçoivent les candidatures sur Workie.
 * Des chiffres, jamais le contenu d'un CV : pour lire un dossier, l'admin
 * passe par la vue entreprise, et sa lecture est inscrite au journal.
 */
export default async function PageProMax() {
  if (!candidaturesOuvertes) notFound();
  const s = await statsProMax();
  if (!s) notFound();
  return <TableauProMax s={s} />;
}
