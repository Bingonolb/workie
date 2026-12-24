import { describe, it, expect } from "vitest";
import { panneCourte, messageErreur, aReprendre, tropDePannes } from "@/lib/synchroOffres/pannes.mjs";
import { agentPour } from "@/lib/synchroOffres/certificats.mjs";

describe("pannes de lecture des offres", () => {
  it("reprend une panne de réseau, jamais un refus", () => {
    for (const m of ["connect ETIMEDOUT 1.2.3.4:443", "délai dépassé", "502 https://x.ch"]) expect(panneCourte(m)).toBe(true);
    for (const m of ["403 https://x.ch", "429 https://x.ch", "flux vide alors que 9 offres sont en ligne", null]) expect(panneCourte(m)).toBe(false);
  });
  it("attend plusieurs heures avant de relire", () => {
    const t = Date.parse("2026-12-24T11:00:00Z");
    expect(aReprendre({ derniere_erreur: "connect ETIMEDOUT", derniere_synchro: "2026-12-24T03:02:00Z" }, t)).toBe(true);
    expect(aReprendre({ derniere_erreur: "connect ETIMEDOUT", derniere_synchro: "2026-12-24T10:30:00Z" }, t)).toBe(false);
    expect(aReprendre({ derniere_erreur: null, derniere_synchro: "2026-12-24T03:02:00Z" }, t)).toBe(false);
  });
  it("donne toujours un message", () => {
    expect(messageErreur({ message: "", code: "ETIMEDOUT" })).toBe("ETIMEDOUT");
    expect(messageErreur({ message: "", errors: [{ code: "ETIMEDOUT" }] })).toBe("ETIMEDOUT");
    expect(messageErreur({})).toBe("erreur inconnue");
  });
  it("ne ferme rien quand la panne paraît être chez nous", () => {
    expect(tropDePannes(12, 520)).toBe(false);
    expect(tropDePannes(200, 520)).toBe(true);
  });
  it("garde le contrôle des certificats", () => {
    expect(agentPour("www.workie.ch")).toBeUndefined();
    expect(agentPour("career.bellfoodgroup.com")?.options.rejectUnauthorized).not.toBe(false);
  });
});
