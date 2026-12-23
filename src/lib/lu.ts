/**
 * Lit la base, et distingue « rien » de « pas pu lire ».
 *
 * Supabase ne lève pas d'erreur : une base occupée rend `data: null`, exactement
 * comme une fiche qui n'existe pas. Pris tel quel, ce vide partait dans le cache
 * et la fiche répondait « introuvable », aux visiteurs comme à Google.
 *
 * Un second essai après une courte pause, puis une erreur : elle n'est jamais
 * mise en cache, et la page garde sa dernière bonne version.
 */
export async function lu<R extends { data: unknown; error: unknown }>(requete: () => PromiseLike<R>, quoi: string): Promise<R> {
  let r = await requete();
  if (r.error) {
    await new Promise(suite => setTimeout(suite, 400));
    r = await requete();
  }
  if (r.error) throw new Error(`lecture impossible (${quoi}) : ${(r.error as { message?: string }).message ?? "sans message"}`);
  return r;
}
