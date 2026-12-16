import { describe, it, expect } from "vitest";
import { randomBytes } from "node:crypto";
import { lirePdf } from "@/lib/pdfCandidature";

/*
 * Le contrôle des CV et lettres : refuser ce qui piège le lecteur, ne jamais
 * refuser un CV ordinaire. Les flux compressés d'un vrai PDF sont des octets
 * quasi aléatoires : une recherche naïve y trouvait « /JS » par hasard, et
 * refusait un CV de 5 Mo sur trois.
 */
function pdf(texte: string, extra = "", flux = ""): string {
  const contenu = `BT /F1 18 Tf 72 760 Td (${texte}) Tj ET${flux}`;
  const objs = [
    `<< /Type /Catalog /Pages 2 0 R ${extra}>>`,
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R >>",
    `<< /Length ${contenu.length} >>\nstream\n${contenu}\nendstream`,
  ];
  let out = "%PDF-1.4\n";
  objs.forEach((o, i) => { out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  return out + "trailer\n<< /Root 1 0 R >>\n%%EOF\n";
}
const fichier = (s: string | Buffer) => new File([new Uint8Array(typeof s === "string" ? Buffer.from(s, "latin1") : s)], "cv.pdf", { type: "application/pdf" });

describe("PDF de candidature", () => {
  it("accepte un PDF ordinaire", async () => {
    expect(await lirePdf(fichier(pdf("CV")))).toMatchObject({ nom: "cv.pdf" });
  });

  it("refuse le JavaScript, en clair ou en hexadécimal, et les fichiers glissés dedans", async () => {
    expect(await lirePdf(fichier(pdf("x", "/OpenAction << /S /JavaScript /JS (app.alert(1)) >> ")))).toEqual({ erreur: "actif" });
    expect(await lirePdf(fichier(pdf("x", "/OpenAction << /S /J#61vaScript /J#53 (app.alert(1)) >> ")))).toEqual({ erreur: "actif" });
    expect(await lirePdf(fichier(pdf("x", "/Names << /EmbeddedFiles 9 0 R >> ")))).toEqual({ erreur: "actif" });
    expect(await lirePdf(fichier(pdf("x", "/OpenAction << /S /Launch /F (cmd.exe) >> ")))).toEqual({ erreur: "actif" });
  });

  it("refuse un fichier à la fois PDF et page web", async () => {
    expect(await lirePdf(fichier(pdf("x").replace("%PDF-1.4\n", "%PDF-1.4\n%<html><script>alert(1)</script>\n")))).toEqual({ erreur: "actif" });
  });

  it("refuse ce qui n'est pas un PDF, et au-delà de 5 Mo", async () => {
    expect(await lirePdf(fichier("Ceci n'est pas un PDF."))).toEqual({ erreur: "format" });
    expect(await lirePdf(fichier(Buffer.concat([Buffer.from(pdf("x")), Buffer.alloc(5 * 1024 * 1024)])))).toEqual({ erreur: "taille" });
  });

  it("ne refuse jamais un CV dont les flux contiennent des octets quelconques", async () => {
    for (let i = 0; i < 25; i++) {
      const r = await lirePdf(fichier(pdf("CV", "", "\n" + randomBytes(300_000).toString("latin1"))));
      expect(r && "erreur" in r ? r.erreur : "ok").toBe("ok");
    }
  });
});
