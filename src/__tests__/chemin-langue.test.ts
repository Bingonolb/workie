import { describe, it, expect } from "vitest";
import { cheminSansLangue } from "@/i18n/chemin";

// Serveur (/fr/ranking) et navigateur (/ranking) doivent lire la même page.
describe("adresse sans préfixe de langue", () => {
  it("retire /fr, /de, /en, /it", () => {
    expect(cheminSansLangue("/fr/ranking")).toBe("/ranking");
    expect(cheminSansLangue("/de/explore")).toBe("/explore");
    expect(cheminSansLangue("/fr")).toBe("/");
    expect(cheminSansLangue("/ranking")).toBe("/ranking");
  });
  it("ne touche pas un mot qui commence pareil", () => {
    expect(cheminSansLangue("/favorites")).toBe("/favorites");
    expect(cheminSansLangue("/delete")).toBe("/delete");
  });
});
