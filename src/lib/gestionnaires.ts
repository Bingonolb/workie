import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Les comptes qui gèrent une fiche, avec leur adresse vérifiée et leur langue.
 *
 * L'adresse vient du compte (auth), jamais de la copie du profil : Workie
 * n'écrit qu'à une adresse confirmée, et une adresse changée depuis le compte
 * est suivie tout de suite.
 */
export async function gestionnairesDe(companyId: string): Promise<{ email: string; prenom: string; langue: string }[]> {
  const admin = createAdminClient();
  const { data } = await admin.from("profiles").select("id, full_name").eq("claimed_company_id", companyId).limit(20);
  const comptes = await Promise.all((data ?? []).map(async p => {
    const { data: u } = await admin.auth.admin.getUserById(p.id as string);
    const user = u?.user;
    if (!user?.email || !user.email_confirmed_at) return null;
    const meta = (user.user_metadata ?? {}) as { langue?: string; first_name?: string };
    return {
      email: user.email,
      prenom: meta.first_name || String(p.full_name ?? "").trim().split(/\s+/)[0] || "",
      langue: meta.langue === "de" ? "de" : "fr",
    };
  }));
  return comptes.filter((c): c is { email: string; prenom: string; langue: string } => !!c);
}
