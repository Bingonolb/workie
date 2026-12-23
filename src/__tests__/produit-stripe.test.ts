import { describe, it, expect, vi } from "vitest";
import { produitDeFiche } from "@/lib/produitStripe";
import { estProMax } from "@/lib/proMax";

const texte = { name: "Workie Pro Max : Essai", description: "d" };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const faux = (o: { retrieve: any; create?: any }) => {
  const products = { retrieve: vi.fn(o.retrieve), create: vi.fn(o.create ?? (async () => ({}))), update: vi.fn(async () => ({})) };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { products } as any;
};
const absent = async () => { throw { code: "resource_missing" }; };

describe("produitDeFiche", () => {
  it("crée le produit de la formule au premier passage", async () => {
    const s = faux({ retrieve: absent });
    expect(await produitDeFiche(s, "c1", "pro_max", texte)).toBe("workie_pro_max_c1");
    expect(s.products.create).toHaveBeenCalledWith(expect.objectContaining({ id: "workie_pro_max_c1", name: texte.name }));
  });
  it("réutilise le produit existant sans rien modifier", async () => {
    const s = faux({ retrieve: async () => ({ active: true, name: texte.name }) });
    await produitDeFiche(s, "c1", "pro_max", texte);
    expect(s.products.create).not.toHaveBeenCalled();
    expect(s.products.update).not.toHaveBeenCalled();
  });
  it("accepte la création croisée de deux onglets", async () => {
    const s = faux({ retrieve: absent, create: async () => { throw { code: "resource_already_exists" }; } });
    expect(await produitDeFiche(s, "c1", "pro", texte)).toBe("workie_pro_c1");
  });
  it("ne cache pas une panne de Stripe", async () => {
    const s = faux({ retrieve: async () => { throw { code: "api_error" }; } });
    await expect(produitDeFiche(s, "c1", "pro", texte)).rejects.toEqual({ code: "api_error" });
    expect(s.products.create).not.toHaveBeenCalled();
  });
});

describe("estProMax après un changement de formule", () => {
  const sub = (product: unknown, niveau?: string) => ({ metadata: { niveau }, items: { data: [{ price: { product } }] } });
  it("le produit facturé passe avant des métadonnées en retard", () => {
    expect(estProMax(sub("workie_pro_max_c1", "pro"))).toBe(true);
    expect(estProMax(sub("workie_pro_c1", "pro_max"))).toBe(false);
    expect(estProMax(sub({ id: "workie_pro_max_c1" }))).toBe(true);
  });
  it("un produit créé par Stripe laisse répondre les métadonnées", () => {
    expect(estProMax(sub("prod_x", "pro_max"))).toBe(true);
    expect(estProMax(sub("prod_x"))).toBe(false);
  });
});
