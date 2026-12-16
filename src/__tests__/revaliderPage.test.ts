import { describe, it, expect, vi, beforeEach } from "vitest";

const appels: unknown[][] = [];
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => { appels.push(a); } }));
vi.mock("@/i18n/config", () => ({ OUVERTES: ["fr", "de"] }));

import { revaliderPage } from "@/lib/revaliderPage";

describe("revaliderPage", () => {
  beforeEach(() => { appels.length = 0; });
  it("nomme le groupe (main) pour un modèle qui y vit", () => {
    revaliderPage("/emploi/offre/[cle]", "page");
    expect(appels).toEqual([["/[lang]/(main)/emploi/offre/[cle]", "page"]]);
  });
  it("laisse les autres modèles tels quels", () => {
    revaliderPage("/espace-entreprise", "layout");
    expect(appels).toEqual([["/[lang]/espace-entreprise", "layout"]]);
  });
  it("un chemin concret : une invalidation par langue", () => {
    revaliderPage("/explore");
    expect(appels).toEqual([["/fr/explore"], ["/de/explore"]]);
  });
});
