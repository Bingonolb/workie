import { describe, it, expect, afterEach, vi } from "vitest";
import { montantFacture, prixEnTest, tarif } from "@/lib/tarifs";
import { abonnementVivant, estProMax } from "@/lib/proMax";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/email", () => ({}));
vi.mock("next/cache", () => ({ revalidateTag: () => {} }));

const env = { ...process.env };
afterEach(() => { process.env = { ...env }; });

describe("prix encaissés", () => {
  it("en production, jamais le prix de test", () => {
    process.env.VERCEL_ENV = "production"; process.env.ABO_PRIX_TEST = "1";
    expect(prixEnTest()).toBe(false);
    expect(montantFacture(tarif("pro_max", "mensuel").chf)).toBe(4990);
    expect(montantFacture(tarif("pro", "annuel").chf)).toBe(54890);
  });
  it("à l'essai, Pro Max ne coûte jamais moins que Pro, et l'année plus que le mois", () => {
    process.env.VERCEL_ENV = "preview"; process.env.ABO_PRIX_TEST = "1";
    const pro = montantFacture(tarif("pro", "mensuel").chf);
    const max = montantFacture(tarif("pro_max", "mensuel").chf);
    expect(pro).toBe(100);
    expect(max).toBeGreaterThanOrEqual(pro);
    expect(montantFacture(tarif("pro", "annuel").chf)).toBeGreaterThan(pro);
  });
});

describe("état de l'abonnement", () => {
  it("un impayé en relance garde l'accès, une résiliation non", () => {
    expect(abonnementVivant({ status: "past_due" })).toBe(true);
    expect(abonnementVivant({ status: "canceled" })).toBe(false);
    expect(abonnementVivant({ status: "incomplete" })).toBe(false);
  });
  it("le niveau se lit dans les métadonnées", () => {
    expect(estProMax({ metadata: { niveau: "pro_max" } })).toBe(true);
    expect(estProMax({ metadata: { niveau: "pro" } })).toBe(false);
    expect(estProMax({})).toBe(false);
  });
});
