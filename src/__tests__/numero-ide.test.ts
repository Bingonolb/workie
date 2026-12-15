import { describe, it, expect } from "vitest";
import { normaliserIde, lienRegistreIde } from "@/lib/numeroIde";

describe("numéro IDE", () => {
  it("accepte un vrai numéro sous toutes ses formes", () => {
    for (const s of ["CHE-116.281.710", "che116281710", "CHE 116 281 710", "116.281.710", "CHE-116.281.710 TVA", "CHE-116.281.710 MWST"]) {
      expect(normaliserIde(s)).toBe("CHE-116.281.710");
    }
  });
  it("refuse une faute de frappe (clé de contrôle)", () => {
    expect(normaliserIde("CHE-116.281.711")).toBeNull();
    expect(normaliserIde("CHE-116.281.71")).toBeNull();
    expect(normaliserIde("")).toBeNull();
    expect(normaliserIde("CHE-116.281.710.1")).toBeNull();
  });
  it("mène au registre de la Confédération", () => {
    expect(lienRegistreIde("CHE-116.281.710")).toBe("https://www.uid.admin.ch/Detail.aspx?uid_id=CHE116281710");
  });
});
