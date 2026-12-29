import { describe, it, expect } from "vitest";
import config from "../../next.config";
import fr from "@/i18n/messages/fr.json";
import de from "@/i18n/messages/de.json";

/**
 * Workie ne compare pas publiquement les employeurs : ni classement, ni score.
 * Les anciennes adresses continuent de mener quelque part.
 */
describe("classement retiré", () => {
  it("redirige définitivement /ranking vers Explorer, dans chaque langue", async () => {
    const regles = await (config as { redirects: () => Promise<{ source: string; destination: string; permanent: boolean }[]> }).redirects();
    const vers = (source: string) => regles.find(r => r.source === source);
    expect(vers("/ranking")).toMatchObject({ destination: "/explore", permanent: true });
    expect(vers("/de/ranking")).toMatchObject({ destination: "/de/explore", permanent: true });
    expect(vers("/jobs")).toMatchObject({ destination: "/explore", permanent: true });
  });

  it("n'en parle plus dans les textes du site", () => {
    expect(JSON.stringify(fr)).not.toMatch(/classement|meilleurs employeurs|plus populaires/i);
    expect(JSON.stringify(de)).not.toMatch(/rangliste|besten schweizer arbeitgeber|am beliebtesten/i);
  });
});
