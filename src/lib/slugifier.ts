/** « Horlogerie & Joaillerie » → « horlogerie-et-joaillerie ». À part : les composants du navigateur s'en servent. */
export function slugifier(t: string): string {
  return t.replace(/&/g, " et ").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
