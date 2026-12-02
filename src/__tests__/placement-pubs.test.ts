import { describe, it, expect } from "vitest";
import { placerPubs } from "@/lib/placementPubs";

/**
 * Publicités dans la grille : jamais de trou en bas de page tant qu'il reste
 * des cartes à charger, une publicité par bloc de rangées, colonne tournante.
 */
const cartes = (n: number) => Array.from({ length: n }, (_, i) => `c${i}`);
const pubs = ["A", "B", "C"];

describe("placement des publicités", () => {
  it("3 colonnes : une pub toutes les 3 rangées, dernière rangée du bloc", () => {
    const cases = placerPubs(cartes(24), pubs, 3, false);
    const pos = cases.flatMap((c, i) => (c.type === "pub" ? [i] : []));
    expect(pos).toEqual([6, 16]); // la troisième fermerait la liste : elle attend la suite
  });

  it("rangée toujours pleine quand il reste des cartes à charger", () => {
    for (const cols of [1, 2, 3, 4]) {
      for (const n of [5, 23, 24, 48, 71]) {
        const cases = placerPubs(cartes(n), pubs, cols, true);
        expect(cases.length % cols).toBe(0);
      }
    }
  });

  it("aucune carte perdue à la fin de la liste", () => {
    const cases = placerPubs(cartes(25), pubs, 3, false);
    expect(cases.filter(c => c.type === "carte")).toHaveLength(25);
  });

  it("une pub ne termine jamais la liste", () => {
    const cases = placerPubs(cartes(6), pubs, 3, false);
    expect(cases[cases.length - 1].type).toBe("carte");
  });

  it("sans annonce, rien n'est inséré", () => {
    expect(placerPubs(cartes(24), [], 3, false).every(c => c.type === "carte")).toBe(true);
  });

  it("téléphone : une pub toutes les 8 cartes environ, pas toutes les 3", () => {
    const cases = placerPubs(cartes(24), pubs, 1, false);
    expect(cases.filter(c => c.type === "pub")).toHaveLength(3);
  });
});
