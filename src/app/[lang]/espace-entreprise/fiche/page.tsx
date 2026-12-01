import { ficheGeree, listerPhotos } from "@/lib/actions/espaceEntreprise";
import { getSecteursEnLigne } from "@/lib/secteursEnLigne";
import { createAdminClient } from "@/lib/supabase/admin";
import { FormulaireFiche } from "./FormulaireFiche";
import { GestionCoulisses } from "./GestionCoulisses";
import { Visibilite } from "./Visibilite";

export default async function PageFiche() {
  const [c, photos, secteurs] = await Promise.all([ficheGeree(), listerPhotos(), getSecteursEnLigne()]);
  if (!c) return null;
  // Les sous-catégories déjà employées, proposées à la saisie : elles restent
  // courtes et cohérentes d'une fiche à l'autre.
  const { data: ss } = await createAdminClient().from("companies").select("sector, subsector").in("sector", secteurs).not("subsector", "is", null).limit(5000);
  const sousSecteurs: Record<string, string[]> = {};
  for (const r of (ss ?? []) as { sector: string; subsector: string }[]) {
    const liste = (sousSecteurs[r.sector] ??= []);
    if (!liste.includes(r.subsector)) liste.push(r.subsector);
  }
  for (const k of Object.keys(sousSecteurs)) sousSecteurs[k].sort((a, b) => a.localeCompare(b, "fr"));
  const listeSecteurs = secteurs.includes(c.sector) ? secteurs : [c.sector, ...secteurs];
  // minmax(0, 1fr) : sans cela, la colonne prenait la largeur de son contenu
  // le plus large et débordait de l'écran sur téléphone.
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16 }}>
      <Visibilite masquee={!!c.masquee} />
      <FormulaireFiche c={c} secteurs={listeSecteurs} sousSecteurs={sousSecteurs} />
      <GestionCoulisses initiales={photos} />
    </div>
  );
}
