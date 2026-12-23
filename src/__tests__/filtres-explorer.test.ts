import { beforeEach, describe, expect, it } from "vitest";
import { lienExplorer, noterFiltres, oublierFiltres } from "@/lib/filtresExplorer";

/** Les filtres d'Explorer survivent à un détour par les favoris ou le profil. */
describe("filtres d'Explorer gardés pendant la visite", () => {
  beforeEach(() => oublierFiltres());

  it("mène à Explorer nu tant qu'aucun filtre n'est posé", () => {
    expect(lienExplorer()).toBe("/explore");
    expect(lienExplorer("swipe")).toBe("/explore?view=swipe");
  });

  it("ramène les mêmes filtres dans Explorer et dans le Swipe", () => {
    noterFiltres(new URLSearchParams("vue=offres&entreprise=rolex,omega&canton=GE&view=swipe"));
    expect(lienExplorer()).toBe("/explore?vue=offres&entreprise=rolex,omega&canton=GE");
    expect(lienExplorer("swipe")).toBe("/explore?vue=offres&entreprise=rolex,omega&canton=GE&view=swipe");
  });

  it("peut imposer la liste sans perdre les filtres", () => {
    noterFiltres(new URLSearchParams("vue=offres&canton=VD"));
    expect(lienExplorer("grid", "entreprises")).toBe("/explore?canton=VD");
  });

  it("tout effacer dans Explorer efface aussi la mémoire", () => {
    noterFiltres(new URLSearchParams("canton=GE"));
    noterFiltres(new URLSearchParams());
    expect(lienExplorer()).toBe("/explore");
  });

  it("ne retient aucun paramètre inconnu", () => {
    noterFiltres(new URLSearchParams("canton=GE&next=//ailleurs.ch"));
    expect(lienExplorer()).toBe("/explore?canton=GE");
  });
});
