import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";

/**
 * Interrupteur « Fiche visible sur Workie ».
 *
 * Une entreprise peut retirer sa fiche du public, et seulement la sienne.
 * Si l'un de ces tests tombe, corriger le code, pas le test.
 */

type Ligne = Record<string, unknown>;
const tables: Record<string, Ligne[]> = {};
function requete(nom: string) {
  const filtres: ((l: Ligne) => boolean)[] = [];
  let maj: Ligne | null = null;
  const lignes = () => (tables[nom] ?? []).filter(l => filtres.every(f => f(l)));
  const q = {
    select: () => q,
    update: (v: Ligne) => { maj = v; return q; },
    eq: (c: string, v: unknown) => { filtres.push(l => l[c] === v); return q; },
    maybeSingle: async () => ({ data: lignes()[0] ?? null, error: null }),
    then: (ok: (r: { data: Ligne[]; error: null }) => unknown) => {
      const touchees = lignes();
      if (maj) for (const l of touchees) Object.assign(l, maj);
      return Promise.resolve({ data: touchees, error: null }).then(ok);
    },
  };
  return q;
}
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: (t: string) => requete(t) }) }));
let utilisateur: { id: string } | null = null;
vi.mock("@/lib/supabase/server", () => ({ getUser: async () => utilisateur, getNiveauAal: async () => "aal1", createClient: async () => ({}) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: vi.fn(), delete: vi.fn() }), headers: async () => new Map() }));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn(), unstable_cache: (f: unknown) => f }));
vi.mock("@/lib/revaliderPage", () => ({ revaliderPage: vi.fn() }));
vi.mock("@/i18n/requete", () => ({ tRequete: async () => (k: string) => k, langueRequete: async () => "fr" }));
vi.mock("@/lib/televersement", () => ({ banniereCadree: vi.fn(), televerserCouverture: vi.fn() }));

const MIENNE = "c0000000-0000-4000-8000-000000000001";
const AUTRE = "c0000000-0000-4000-8000-000000000002";
const PERSONNE = "a0000000-0000-4000-8000-000000000001";

let espace: typeof import("@/lib/actions/espaceEntreprise");
beforeAll(async () => { espace = await import("@/lib/actions/espaceEntreprise"); }, 60_000);

beforeEach(() => {
  utilisateur = { id: PERSONNE };
  tables.profiles = [{ id: PERSONNE, role: "user", claimed_company_id: MIENNE }];
  tables.companies = [
    { id: MIENNE, name: "Morinaj", is_subscribed: true, masquee: false },
    { id: AUTRE, name: "Autre", is_subscribed: true, masquee: false },
  ];
});

describe("visibilité de la fiche", () => {
  it("masque puis remet en ligne la fiche de l'entreprise", async () => {
    expect(await espace.changerVisibilite(false)).toEqual({});
    expect(tables.companies[0].masquee).toBe(true);
    expect(await espace.changerVisibilite(true)).toEqual({});
    expect(tables.companies[0].masquee).toBe(false);
  });

  it("ne touche jamais la fiche d'une autre entreprise", async () => {
    await espace.changerVisibilite(false);
    expect(tables.companies[1].masquee).toBe(false);
  });

  it("refuse une valeur qui n'est pas un vrai booléen", async () => {
    const r = await espace.changerVisibilite("false" as unknown as boolean);
    expect(r.error).toBeTruthy();
    expect(tables.companies[0].masquee).toBe(false);
  });

  it("sans compte connecté, rien ne change", async () => {
    utilisateur = null;
    expect((await espace.changerVisibilite(false)).error).toBeTruthy();
    expect(tables.companies[0].masquee).toBe(false);
  });

  it("sans abonnement actif, rien ne change", async () => {
    tables.companies[0].is_subscribed = false;
    expect((await espace.changerVisibilite(false)).error).toBeTruthy();
    expect(tables.companies[0].masquee).toBe(false);
  });
});
