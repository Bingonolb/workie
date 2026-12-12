import { describe, it, expect } from "vitest";
import { cantonOffre } from "@/lib/offres";

describe("canton d'une offre", () => {
  it.each([
    ["Genève", null, "GE"], ["Meyrin", null, "GE"], ["Lugano, TI", null, "TI"],
    ["Bern-Brünnen", null, "BE"], ["Restaurant St.Gallen Shopping Arena", null, "SG"],
    ["Bahnhof Bern", null, "BE"], ["Saint-Imier", null, "BE"], ["Küsnacht", null, "ZH"],
    ["Küssnacht a. R.", null, "SZ"], ["Domat/Ems", null, "GR"], ["Vaduz", null, "FL"],
    ["Buchs", null, "SG"], ["Buchs", "AG", "AG"], ["Reinach", "AG", "AG"], ["Brügg", "BE", "BE"],
  ])("%s (fiche %s) → %s", (lieu, fiche, attendu) => {
    expect(cantonOffre(lieu, fiche)).toBe(attendu);
  });
  it("ne devine pas", () => {
    for (const lieu of ["Télétravail", "Suisse romande", "Frankfurt am Main", "Neuenburg am Rhein", null, ""]) expect(cantonOffre(lieu)).toBeNull();
  });
});
