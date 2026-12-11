import { describe, it, expect } from "vitest";
import { metierOffre } from "@/lib/offres";

describe("métier d'une offre", () => {
  it.each([
    ["Chauffeur Kat. CE (m/w/d)", "logistique"],
    ["Fachverkäufer*in Fleisch Migros Claramarkt", "vente"],
    ["Juriste en droit bancaire", "droit"],
    ["Comptable 80-100%", "finance"],
    ["Infirmier/ère diplômé·e", "sante"],
    ["Koch/Köchin EFZ", "hotellerie"],
    ["Polymécanicien CFC", "technique"],
    ["Bauleiter Hochbau", "construction"],
    ["Digital Analytics Specialist", "informatique"],
    ["Kindergartenlehrperson, Schule Buchwiesen", "enseignement"],
    ["Audit Manager", "finance"], // « it » ne se lit pas dans « audit »
  ])("%s → %s", (titre, attendu) => expect(metierOffre(titre, "")).toBe(attendu));

  it("ne devine pas : un titre muet sans texte reste « autres »", () => {
    expect(metierOffre("Spécialiste", "")).toBe("autres");
  });
});
