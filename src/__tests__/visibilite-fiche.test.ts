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
    limit: () => q,
    maybeSingle: async () => ({ data: lignes()[0] ? { ...lignes()[0] } : null, error: null }),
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
vi.mock("@/lib/televersement", () => ({ banniereCadree: (u: string | null) => u, televerserCouverture: async () => ({}) }));
vi.mock("@/lib/secteursEnLigne", () => ({ getSecteursEnLigne: async () => ["Immobilier & Gérance", "Banques"] }));

const MIENNE = "c0000000-0000-4000-8000-000000000001";
const AUTRE = "c0000000-0000-4000-8000-000000000002";
const PERSONNE = "a0000000-0000-4000-8000-000000000001";

let espace: typeof import("@/lib/actions/espaceEntreprise");
beforeAll(async () => { espace = await import("@/lib/actions/espaceEntreprise"); }, 60_000);

beforeEach(() => {
  utilisateur = { id: PERSONNE };
  tables.entreprises_traductions = [{ company_id: MIENNE, langue: "de", subsector: "Immobilienentwicklung" }];
  tables.profiles = [{ id: PERSONNE, role: "user", claimed_company_id: MIENNE }];
  tables.revendications = [{ id: "r1", user_id: PERSONNE, company_id: MIENNE, statut: "active" }];
  tables.companies = [
    { id: MIENNE, name: "Morinaj", sector: "Immobilier & Gérance", subsector: "Développement immobilier", city: "Pully", canton: "VD", is_subscribed: true, masquee: false },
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

function formulaire(champs: Record<string, string>) {
  const fd = new FormData();
  const base = { name: "Morinaj", sector: "Immobilier & Gérance", subsector: "Développement immobilier", city: "Pully", canton: "VD", description: "Texte", website_url: "", langues: "FR", employee_range: "" };
  for (const [k, v] of Object.entries({ ...base, ...champs })) fd.set(k, v);
  return fd;
}

describe("identité de la fiche, modifiable par l'entreprise", () => {
  it("change le nom, la catégorie, la sous-catégorie et le lieu", async () => {
    const r = await espace.modifierFiche(formulaire({ name: "Morinaj Immobilier", sector: "Banques", subsector: "Banque privée", city: "Lausanne", canton: "VD" }));
    expect(r.error).toBeUndefined();
    expect(tables.companies[0]).toMatchObject({ name: "Morinaj Immobilier", sector: "Banques", subsector: "Banque privée", city: "Lausanne", canton: "VD" });
  });

  it("refuse une catégorie qui n'est pas en ligne (la fiche disparaîtrait)", async () => {
    expect((await espace.modifierFiche(formulaire({ sector: "Tech" }))).error).toBe("ficheForm.eCategorie");
    expect(tables.companies[0].sector).toBe("Immobilier & Gérance");
  });

  it("refuse un nom vide et un canton inconnu", async () => {
    expect((await espace.modifierFiche(formulaire({ name: " " }))).error).toBe("ficheForm.eNom");
    expect((await espace.modifierFiche(formulaire({ canton: "XX" }))).error).toBe("ficheForm.eCanton");
  });

  it("toute la Suisse : Multi-sites et CH, quelle que soit la ville saisie", async () => {
    await espace.modifierFiche(formulaire({ canton: "CH", city: "multisites" }));
    expect(tables.companies[0]).toMatchObject({ city: "Multi-sites", canton: "CH" });
  });

  it("sous-catégorie changée : l'ancienne traduction est retirée", async () => {
    await espace.modifierFiche(formulaire({ subsector: "Promotion" }));
    expect(tables.entreprises_traductions[0].subsector).toBeNull();
  });
});

describe("accès à l'espace entreprise", () => {
  it("se ferme dès que l'administration retire l'accès (demande annulée)", async () => {
    expect(await espace.ficheGeree()).not.toBeNull();
    tables.revendications = [{ id: "r1", user_id: PERSONNE, company_id: MIENNE, statut: "annulee" }];
    expect(await espace.ficheGeree()).toBeNull();
  });
});
