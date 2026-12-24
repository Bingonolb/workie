import { describe, it, expect } from "vitest";
import { POSTES, postesDuTitre, motifSql, compterPostes } from "@/lib/postes";
import { slugifier } from "@/lib/slugifier";
import { pagesVillesMetiers, lienOffres, variantesVille } from "@/lib/pagesEmploi";
import { langueCanonique } from "@/lib/langueCanonique";
import { aVille } from "@/i18n/lieux";

const comptes = {
  villes: [
    { ville: "Genève", canton: "GE", n: 800, employeurs: 70 },
    { ville: "Lausanne", canton: "VD", n: 477, employeurs: 80 },
    { ville: "Winterthour", canton: "ZH", n: 390, employeurs: 40 },
    { ville: "Buchs", canton: "AG", n: 22, employeurs: 5 },
    { ville: "Buchs", canton: "SG", n: 48, employeurs: 9 },
    { ville: "Vaduz", canton: "FL", n: 30, employeurs: 4 },
  ],
  metiers: [
    { metier: "vente", canton: null, n: 3000, employeurs: 90 },
    { metier: "vente", canton: "VD", n: 200, employeurs: 30 },
  ],
};
const pages = pagesVillesMetiers(comptes, new Set(["geneve", "vaud"]), []);
const slugs = pages.map(p => p.slug);

describe("pages de ville et de métier", () => {
  it("ne double pas la page d'un canton du même nom", () => expect(slugs).not.toContain("geneve"));
  it("garde la plus grande de deux villes homonymes", () => {
    expect(slugs.filter(s => s === "buchs")).toHaveLength(1);
    expect(pages.find(p => p.slug === "buchs")).toMatchObject({ canton: "SG", o: 48 });
  });
  it("ignore ce qui n'est pas un canton suisse", () => expect(slugs).not.toContain("vaduz"));
  it("fabrique les adresses de métier", () => expect(slugs).toEqual(expect.arrayContaining(["metier/vente", "metier/vente/vaud"])));
  it("mène aux mêmes offres dans Explorer", () => {
    expect(lienOffres(pages.find(p => p.slug === "lausanne")!)).toBe("/explore?vue=offres&q=Lausanne&canton=VD");
    expect(lienOffres(pages.find(p => p.slug === "metier/vente")!)).toBe("/explore?vue=offres&metier=vente");
  });
  it("lit les deux orthographes de Winterthour", () => expect(variantesVille("Winterthour")).toEqual(["Winterthour", "Winterthur"]));
  it("met la bonne préposition", () => {
    expect(aVille("Lausanne", "fr")).toBe("à Lausanne");
    expect(aVille("Le Locle", "fr")).toBe("au Locle");
    expect(aVille("Bienne", "de")).toBe("in Biel");
  });
});

describe("adresse déclarée d'une offre", () => {
  it("n'est allemande que pour une offre en allemand", () => {
    for (const l of ["fr", "en", "it", null, undefined]) expect(langueCanonique(l)).toBe("fr");
  });
});

describe("métiers reconnus dans un titre", () => {
  const slugs = (t: string) => postesDuTitre(t).map(p => p.slug);
  it.each([
    ["Dipl. Pflegefachperson Herzchirurgie", "infirmier"],
    ["Infirmier·ère diplômé·e 80-100%", "infirmier"],
    ["Verkäufer:in Frischprodukte (Abends)", "vendeur"],
    ["Oberärztin / Oberarzt Neuropädiatrie", "medecin"],
    ["Köchin / Koch", "cuisinier"],
    ["Bäcker:in - Konditor:in", "boulanger"],
    ["Senior Sachbearbeiter:in Finanzbuchhaltung", "comptable"],
    ["Mécatronicien/ne / Mécanicien/ne en maintenance d'automobiles", "mecanicien-automobile"],
    ["Chauffeur | Chauffeuse CE 40 %", "chauffeur"],
    ["Technicien*ne de maintenance", "technicien-de-maintenance"],
    ["Apprentis gestionnaires du commerce de détail CFC", "gestionnaire-du-commerce-de-detail"],
    ["Netzelektriker:in Freileitungsbau", "electricien-de-reseau"],
    ["Projektingenieur:in Tiefbau", "ingenieur"],
    ["Betriebsmechaniker", "mecanicien"],
    ["Sicherheitsmitarbeiter Objektschutz", "agent-de-securite"],
    ["Steuerexpertin/Steuerexperte (80–100%)", "fiscaliste"],
    ["Rechtsanwältin/Rechtsanwalt Private Clients", "juriste"],
  ])("%s → %s", (titre, slug) => expect(slugs(titre)).toContain(slug));
  it.each([
    ["Detailhandelsfachfrau:mann EFZ \"Gestalten von Einkaufserlebnissen\"", "acheteur"],
    ["Architecte informatique SAP", "architecte"],
    ["Horloger Confirmé Service Client", "service-client"],
    ["Mécanicien de locomotive", "mecanicien"],
    ["Secrétaire médecin-chef", "medecin"],
    ["Backend Developer", "boulanger"],
    ["Verkäufer:in Metzgerei", "boucher"],
    ["LKW-Mechatroniker", "chauffeur"],
    ["Accounting Policies Expert", "policier"],
    ["Lehrstelle Detailhandelsfachfrau", "vendeur"],
    ["Architecte données", "architecte"],
  ])("%s n'est pas %s", (titre, slug) => expect(slugs(titre)).not.toContain(slug));
  it("n'a ni doublon d'adresse ni motif illisible", () => {
    expect(new Set(POSTES.map(p => p.slug)).size).toBe(POSTES.length);
    for (const p of POSTES) { expect(slugifier(p.slug)).toBe(p.slug); expect(motifSql(p.re)).not.toMatch(/\\b/); }
  });
  it("ne crée une page que pour au moins trois employeurs", () => {
    const c = { villes: [], metiers: [], postes: [{ poste: "comptable", canton: null, n: 20, employeurs: 17 }, { poste: "horloger", canton: "JU", n: 12, employeurs: 2 }] };
    expect(pagesVillesMetiers(c, new Set(), []).map(p => p.slug)).toEqual(["comptable"]);
  });
});

describe("compterPostes", () => {
  it("compte par canton et en Suisse, employeurs distincts, exclusions et contrats respectés", () => {
    const r = compterPostes([
      ["infirmiere", null, "GE", "a", 9], ["infirmier chef", null, "GE", "b", 1], ["infirmier", null, null, "a", 2],
      ["lehrstelle verkaufer", "Apprentissage", "ZH", "c", 12], [null, null, "ZH", "c", 50],
    ]);
    const de = (poste: string) => r.filter(x => x.poste === poste);
    expect(de("infirmier")).toEqual([{ poste: "infirmier", canton: null, n: 12, employeurs: 2, premiers: [["a", 11], ["b", 1]] }, { poste: "infirmier", canton: "GE", n: 10, employeurs: 2, premiers: [["a", 9], ["b", 1]] }]);
    expect(de("vendeur")).toEqual([]);
    expect(postesDuTitre("Junior Consultant").map(p => p.slug)).toContain("premier-emploi");
    expect(postesDuTitre("Junior / Senior Consultant").map(p => p.slug)).not.toContain("premier-emploi");
    expect(postesDuTitre("Auxiliaire de santé").map(p => p.slug)).not.toContain("job-d-appoint");
    expect(de("apprentissage").map(x => [x.canton, x.n])).toEqual([[null, 12], ["ZH", 12]]);
  });
});
