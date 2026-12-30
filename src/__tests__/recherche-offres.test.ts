import { PAR_SLUG, POSTES, motRecherche } from "@/lib/postes";
import { describe, it, expect } from "vitest";
import { analyser, corriger, pertinence } from "@/lib/rechercheOffres";

const vocab = new Set(["vendeuse", "verkaufer", "developer", "comptable", "koch", "infirmiere"]);

describe("recherche d'offres", () => {
  it("traduit le métier dans les quatre langues", () => {
    const r = analyser("vendeur", vocab);
    expect(r.groupes[0]).toEqual(expect.arrayContaining(["vend", "verkauf", "sales", "vendit"]));
    const b = analyser("Buchhalter", vocab);
    expect(b.groupes[0]).toEqual(expect.arrayContaining(["comptab", "accountant"]));
  });
  it("ignore accents et majuscules", () => {
    expect(analyser("Développeur", vocab).groupes[0]).toEqual(expect.arrayContaining(["entwickler", "developer"]));
  });
  it("comprend le taux, la langue, le contrat", () => {
    const r = analyser("comptable CDI anglais 80%", vocab);
    expect(r.taux).toBe(80);
    expect(r.langues).toEqual(["en"]);
    expect(r.contrats).toEqual(["CDI"]);
    expect(r.groupes).toHaveLength(1);
    expect(analyser("infirmière 60-80 %", vocab).taux).toBe(80);
    expect(analyser("vente temps partiel", vocab).partiel).toBe(true);
    expect(analyser("Lehrstelle Koch", vocab).contrats).toEqual(["Apprentissage"]);
  });
  it("classe le mot tapé avant ses équivalents", () => {
    const r = analyser("manager", vocab);
    const titres = ["head of dach", "payroll manager 80-100%", "manager operations", "teamleiter verkauf"];
    const classes = [...titres].sort((a, b) => pertinence(b, r) - pertinence(a, r));
    expect(classes.slice(0, 2)).toEqual(["manager operations", "payroll manager 80-100%"]);
  });
  it("corrige une faute de frappe", () => {
    expect(corriger("vendeue", vocab)).toBe("vendeuse");
    expect(corriger("comptabel", vocab)).toBe("comptable");
  });
  it("ne garde que des caractères sûrs pour la base", () => {
    const r = analyser("dev'); drop table --", vocab);
    for (const g of r.groupes) for (const v of g) expect(v).toMatch(/^[a-z0-9 -]+$/);
  });

  it("reconnaît un lieu, ses noms dans les autres langues, sans confondre un métier", () => {
    const villes = new Set(["lausanne", "zurich", "la chaux-de-fonds"]);
    const r = analyser("infirmier Lausanne", vocab, villes);
    expect(r.lieux).toEqual([["lausanne", "losanna"]]);
    expect(r.groupes.length).toBe(1);
    expect(analyser("Koch Genf", vocab, villes).lieux[0]).toContain("geneve");
    expect(analyser("vendeur", vocab, new Set(["vendeur"])).lieux).toEqual([]);
  });

  it("reconnaît un métier en plusieurs mots, sans le découper", () => {
    for (const [saisie, slug] of [["Chef de projet", "chef-de-projet"], ["Gérant de magasin", "gerant-de-magasin"], ["Ingénieur civil", "ingenieur-civil"],
      ["Fachmann Gesundheit", "assc"], ["Employé de commerce", "employe-de-commerce"], ["Conseiller clientèle", "conseiller-clientele"]] as const) {
      const r = analyser(saisie);
      expect(r.metier?.re, saisie).toBe(PAR_SLUG.get(slug)!.re);
      expect(r.groupes, saisie).toEqual([]);
    }
  });
  it("garde le reste de la saisie autour du métier", () => {
    const r = analyser("chef de projet informatique lausanne 80%", new Set(), new Set(["lausanne"]));
    expect(r.metier).toBeTruthy();
    expect(r.groupes).toHaveLength(1);
    expect(r.lieux).toEqual([["lausanne", "losanna"]]);
    expect(r.taux).toBe(80);
  });
  it("« chef » seul désigne un responsable, pas seulement un cuisinier", () => {
    const r = analyser("chef");
    expect(r.metier).toBeUndefined();
    expect(r.groupes[0]).toContain("leiter");
  });
  it("chaque métier proposé dans la recherche retrouve ses propres offres", () => {
    for (const p of POSTES.filter(x => !x.contrat)) for (const l of ["fr", "de"] as const) {
      const r = analyser(motRecherche(p, l));
      expect(r.groupes.length + (r.metier ? 1 : 0), `${p.slug} ${l}`).toBeGreaterThan(0);
      if (r.metier && r.metier.re !== p.re) console.log("autre métier :", p.slug, l, motRecherche(p, l));
    }
  });
});
