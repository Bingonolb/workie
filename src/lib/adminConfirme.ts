import { getNiveauAal } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Vrai si la session est celle de l'admin, code à 6 chiffres compris.
 * Hors d'un fichier « use server » : ce contrôle ne doit pas devenir une
 * action appelable depuis le navigateur.
 */
export async function estAdminConfirme(userId: string): Promise<boolean> {
  const [{ data }, niveau] = await Promise.all([
    createAdminClient().from("profiles").select("role").eq("id", userId).maybeSingle(),
    getNiveauAal(),
  ]);
  return data?.role === "admin" && niveau === "aal2";
}
