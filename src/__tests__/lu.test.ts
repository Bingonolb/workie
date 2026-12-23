import { describe, expect, it, vi } from "vitest";
import { lu } from "@/lib/lu";

/** Une base occupée n'est pas une fiche qui n'existe pas. */
describe("lecture de la base", () => {
  it("laisse passer une absence réelle", async () => {
    await expect(lu(async () => ({ data: null, error: null }), "fiche")).resolves.toEqual({ data: null, error: null });
  });
  it("réessaie une fois après une erreur passagère", async () => {
    const r = vi.fn().mockResolvedValueOnce({ data: null, error: { message: "timeout" } }).mockResolvedValueOnce({ data: { id: 1 }, error: null });
    expect((await lu(r, "fiche")).data).toEqual({ id: 1 });
    expect(r).toHaveBeenCalledTimes(2);
  });
  it("lève si la base reste illisible, au lieu de rendre du vide", async () => {
    await expect(lu(async () => ({ data: null, error: { message: "timeout" } }), "fiche")).rejects.toThrow("timeout");
  });
});
