import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { planEnXml } from "@/lib/planEnXml";

describe("plan du site", () => {
  it("échappe les adresses et écrit langues et images", () => {
    const x = planEnXml([{ url: "https://x.ch/a", images: ["https://x.ch/i?l=fr&v=1"], alternates: { languages: { "de-CH": "https://x.ch/de/a" } }, priority: 0.8 }]);
    expect(x).toContain("<image:loc>https://x.ch/i?l=fr&amp;v=1</image:loc>");
    expect(x).toContain('hreflang="de-CH" href="https://x.ch/de/a"');
  });
  it("n'est jamais fabriqué à la construction", () => {
    expect(existsSync("src/app/sitemap.ts")).toBe(false);
  });
});
