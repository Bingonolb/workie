import { describe, it, expect } from "vitest";
import { randomBytes } from "node:crypto";
import { deflateSync } from "node:zlib";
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

  it("refuse les contournements par commentaire et par faux flux", async () => {
    // Un commentaire qui imite un flux : le lecteur PDF voit l'action.
    expect(await lirePdf(fichier(pdf("x").replace("trailer", "%stream\n5 0 obj<</OpenAction<</S/JavaScript/JS(app.alert(1))>>>>endobj\n%endstream\ntrailer")))).toEqual({ erreur: "actif" });
    // Un commentaire qui coupe la marque en deux.
    expect(await lirePdf(fichier(pdf("x", "/OpenAction << /S%x\n/JavaScript /JS 9 0 R >> ")))).toEqual({ erreur: "actif" });
    // Actions automatiques, ouverture d'un autre fichier, signal envoyé à l'ouverture.
    expect(await lirePdf(fichier(pdf("x", "/AA << /O 9 0 R >> ")))).toEqual({ erreur: "actif" });
    expect(await lirePdf(fichier(pdf("x", "/OpenAction << /S /GoToR /F (x.pdf) >> ")))).toEqual({ erreur: "actif" });
    expect(await lirePdf(fichier(pdf("x", "/OpenAction << /S /URI /URI (https://exemple.test/vu) >> ")))).toEqual({ erreur: "actif" });
  });

  it("lit les flux d'objets compressés", async () => {
    const objStm = (contenu: string) => {
      const z = deflateSync(Buffer.from(contenu, "latin1"));
      return `\n<< /Type /ObjStm /N 1 /First 4 /Filter /FlateDecode /Length ${z.length} >>\nstream\n${z.toString("latin1")}\nendstream`;
    };
    const avec = (contenu: string) => pdf("x").replace("trailer", `5 0 obj${objStm(contenu)}\nendobj\ntrailer`);
    expect(await lirePdf(fichier(avec("6 0 << /S /JavaScript /JS (app.alert(1)) >>")))).toEqual({ erreur: "actif" });
    expect(await lirePdf(fichier(avec("6 0 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")))).toMatchObject({ nom: "cv.pdf" });
  });

  it("refuse un fichier à la fois PDF et page web", async () => {
    expect(await lirePdf(fichier(pdf("x").replace("%PDF-1.4\n", "%PDF-1.4\n%<html><script>alert(1)</script>\n")))).toEqual({ erreur: "actif" });
  });

  it("refuse ce qui n'est pas un PDF, et au-delà de 4 Mo", async () => {
    expect(await lirePdf(fichier("Ceci n'est pas un PDF."))).toEqual({ erreur: "format" });
    expect(await lirePdf(fichier(Buffer.concat([Buffer.from(pdf("x")), Buffer.alloc(4 * 1024 * 1024)])))).toEqual({ erreur: "taille" });
  });

  it("ne refuse jamais un CV dont les flux contiennent des octets quelconques", async () => {
    for (let i = 0; i < 25; i++) {
      const r = await lirePdf(fichier(pdf("CV", "", "\n" + randomBytes(300_000).toString("latin1"))));
      expect(r && "erreur" in r ? r.erreur : "ok").toBe("ok");
    }
  });
});
