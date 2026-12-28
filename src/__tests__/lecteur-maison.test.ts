import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LECTEURS } from "@/lib/synchroOffres/moteur.mjs";

// Un faux site carrière : une offre en Suisse, une à l'étranger, une spontanée.
const PAGES: Record<string, string> = {
  "/jobs": `<a href="/job/1#form"><h3>Horloger</h3></a><i>Switzerland, Boudry</i>
    <a href="/job/2"><h3>Monteur</h3></a><i>Germany, Rottweil</i>
    <a href="/job/3"><h3>Candidature spontanée</h3></a><i>Switzerland, Boudry</i>`,
  "/job/1": "<title>Horloger</title><nav>Menu</nav><h1>Horloger (H/F)</h1><p>Vous réglez les montres.</p><footer>Pied</footer>",
};
let serveur: Server; let base = "";
beforeAll(async () => {
  serveur = createServer((q, r) => { const p = PAGES[q.url ?? ""]; r.statusCode = p ? 200 : 404; r.end(p ?? ""); });
  await new Promise<void>(ok => serveur.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
});
afterAll(() => { serveur.close(); });

const bloc = '<a href="(?<url>/job/[^"]+)">(?<titre>[\\s\\S]*?)</a><i>(?<lieu>[^<]*)</i>';
const lire = (params: object) => (LECTEURS as unknown as Record<string, (p: object) => Promise<{ titre: string; lieu: string; url: string; detail: () => Promise<Record<string, unknown>> }[]>>).maison({ liste: `${base}/jobs`, bloc, ...params });

describe("lecteur des sites « maison »", () => {
  it("ne garde que la Suisse, lit le lieu de la liste et le seul texte de l'annonce", async () => {
    const offres = await lire({ suisse: "Switzerland", sauf: "spontan", titre: "<h1>([^<]+)</h1>", corps: "</h1>", fin: "<footer" });
    expect(offres.map(o => [o.titre, o.lieu, o.url])).toEqual([["Horloger", "Boudry", `${base}/job/1`]]);
    expect(await offres[0].detail()).toEqual({ titre: "Horloger (H/F)", lieu: undefined, html: "<p>Vous réglez les montres.</p>", suisse: true });
  });
  it("signale une page dont le texte est introuvable au lieu d'inventer", async () => {
    const offres = await lire({ suisse: "Switzerland", sauf: "spontan", corps: "<section>" });
    await expect(offres[0].detail()).rejects.toThrow("introuvable");
  });
});
