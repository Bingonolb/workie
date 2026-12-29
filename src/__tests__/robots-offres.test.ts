import { describe, it, expect, vi } from "vitest";
import { reglesRobots, regleQuiInterdit, consignes, verifierRobots, RefusRobots } from "@/lib/synchroOffres/robots.mjs";
import { sansCoordonnees } from "@/lib/synchroOffres/regles.mjs";

const interdit = (txt: string, url: string) => regleQuiInterdit(reglesRobots(txt), url);

describe("consignes robots.txt", () => {
  it("respecte une interdiction pour tous", () => {
    expect(interdit("User-agent: *\nDisallow: /", "https://a.ch/jobs")).toBe("/");
    expect(interdit("User-agent: *\nDisallow:", "https://a.ch/jobs")).toBeNull();
  });
  it("lit les motifs et la chaîne de requête", () => {
    const t = "User-agent: *\nDisallow: /*company\nDisallow: /*.pdf$";
    expect(interdit(t, "https://a.ch/career?company=X")).toBe("/*company");
    expect(interdit(t, "https://a.ch/a.pdf")).toBe("/*.pdf$");
    expect(interdit(t, "https://a.ch/a.pdf?x=1")).toBeNull();
  });
  it("la règle la plus précise l'emporte", () => {
    expect(interdit("User-agent: *\nDisallow: /\nAllow: /jobs", "https://a.ch/jobs/1")).toBeNull();
  });
  it("une consigne à notre nom remplace la consigne générale", () => {
    const t = "User-agent: Autre\nUser-agent: WorkieSync\nDisallow: /jobs\n\nUser-agent: *\nDisallow:";
    expect(interdit(t, "https://a.ch/jobs/1")).toBe("/jobs");
    expect(interdit("User-agent: GPTBot\nDisallow: /", "https://a.ch/jobs")).toBeNull();
  });
  it("sans réponse claire, on ne lit pas", () => {
    expect(() => consignes(429, "")).toThrow(/illisibles/);
    expect(() => consignes(503, "")).toThrow(/illisibles/);
    expect(consignes(404, "")).toEqual([]);
    expect(consignes(200, "<!DOCTYPE html><p>Disallow: /</p>")).toEqual([]);
    expect(regleQuiInterdit(consignes(403, ""), "https://a.ch/x")).toBe("/");
  });
  it("demande une seule fois par site et lève un refus", async () => {
    const lire = vi.fn(async () => ({ status: 200, text: async () => "User-agent: *\nDisallow: /prive" }));
    await verifierRobots("https://essai-robots.test/jobs", lire);
    await expect(verifierRobots("https://essai-robots.test/prive/1", lire)).rejects.toBeInstanceOf(RefusRobots);
    expect(lire).toHaveBeenCalledTimes(1);
  });
});

describe("aperçu sans coordonnées de personnes", () => {
  it("retire la phrase qui porte un e-mail, un téléphone ou un nom", () => {
    const poste = "Vous gérez les commandes et conseillez la clientèle au magasin.";
    expect(sansCoordonnees(`${poste} Écrivez à jean.dupont@exemple.ch pour postuler.`)).toBe(poste);
    expect(sansCoordonnees(`${poste} Questions au 044 123 45 67.`)).toBe(poste);
    expect(sansCoordonnees(`${poste} Frau Müller gibt Ihnen gerne Auskunft.`)).toBe(poste);
    expect(sansCoordonnees(`${poste} Tel. +41 44 123 45 67.`)).not.toMatch(/\d{2} \d{2}/);
  });
  it("laisse le reste intact", () => {
    for (const s of ["Entrée le 01.02.2027 ou à convenir, taux de 80 à 100 %.", "Ob Frau oder Mann, du passt zu uns ins Team.", "Lohn von 100 000 bis 120 000 Franken pro Jahr."])
      expect(sansCoordonnees(s)).toBe(s);
  });
});
