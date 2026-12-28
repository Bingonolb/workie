import { describe, it, expect } from "vitest";
import { jugerPage, aRetirer } from "@/lib/synchroOffres/liens.mjs";

const url = "https://x.ch/offre/12";
const juger = (o: object) => jugerPage({ status: 200, html: "", titre: "Technicien Géomatique", demandee: url, finale: url, ...o });

describe("page d'une offre", () => {
  it("reconnaît une offre ouverte, même quand elle dit « until the position is filled »", () => {
    expect(juger({ html: "<h1>Technicien géomatique</h1><p>Applications are reviewed until the position is filled.</p>" })).toBe("ouverte");
  });
  it("reconnaît une page disparue", () => {
    expect(juger({ status: 404 })).toBe("disparue");
    expect(juger({ html: "<h1>Technicien géomatique</h1>The job posting you're looking for might have closed, or it has been removed." })).toBe("disparue");
    expect(juger({ html: "<h1>Nos métiers</h1>", finale: "https://x.ch/carrieres" })).toBe("disparue");
  });
  it("ne prend pas une nouvelle adresse de l'offre pour une disparition", () => {
    expect(juger({ titre: "Verkäufer/in 100%", html: "<h1>Verk&auml;uferin 100%</h1>", finale: "https://x.ch/job/Kloten/1165636855" })).toBe("ouverte");
    expect(juger({ html: "<div id=app></div>", finale: "https://x.ch/job/Kloten/1165636855" })).toBe("inconnue");
    expect(juger({ html: "Keine Details", demandee: "https://x.ch/Vacancies/877/Description/1", finale: "https://x.ch/Vacancies/877/Description/1/Default" })).toBe("inconnue");
    expect(juger({ titre: "Support Operator Technik Schienenfahrzeuge", html: "Support, Operator, Technik", finale: "https://x.ch/careers" })).toBe("disparue");
  });
  it("ne conclut rien d'un refus, d'une panne ou d'une page vide sans navigateur", () => {
    for (const status of [403, 429, 500, 503]) expect(juger({ status })).toBe("inconnue");
    expect(juger({ html: "<div id=app></div><script>'no longer available'</script>" })).toBe("inconnue");
  });
  it("attend deux constats, plus espacés quand tout un site disparaît", () => {
    const t = Date.parse("2026-12-28T12:00:00Z");
    expect(aRetirer({ echecs: 0, disparueDepuis: null, massif: false }, t)).toBe(false);
    expect(aRetirer({ echecs: 1, disparueDepuis: "2026-12-28T10:30:00Z", massif: false }, t)).toBe(true);
    expect(aRetirer({ echecs: 1, disparueDepuis: "2026-12-28T10:30:00Z", massif: true }, t)).toBe(false);
    expect(aRetirer({ echecs: 1, disparueDepuis: "2026-12-27T20:00:00Z", massif: true }, t)).toBe(true);
  });
});
