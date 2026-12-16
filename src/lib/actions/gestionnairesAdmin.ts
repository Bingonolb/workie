"use server";

import { getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { estAdminConfirme } from "@/lib/adminConfirme";
import { revaliderPage } from "@/lib/revaliderPage";

/*
 * Admin : qui gère une fiche, et retirer l'accès d'un compte (une personne
 * qui a quitté l'entreprise). Retirer l'accès annule sa demande et délie son
 * compte : l'espace entreprise, les candidatures et les CV lui sont fermés à
 * la requête suivante. L'abonnement Stripe n'est pas touché.
 */

const UUID = /^[0-9a-f-]{36}$/i;

export type Gestionnaire = { id: string; email: string; nom: string; depuis: string | null };

async function adminConfirme(): Promise<string | null> {
  const user = await getUser();
  return user && await estAdminConfirme(user.id) ? user.id : null;
}

export async function gestionnairesFiche(companyId: string): Promise<Gestionnaire[] | null> {
  if (!UUID.test(companyId) || !(await adminConfirme())) return null;
  const admin = createAdminClient();
  const { data } = await admin.from("profiles").select("id, full_name").eq("claimed_company_id", companyId).limit(20);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: revs } = await (admin.from("revendications" as any) as any).select("user_id, activee_le").eq("company_id", companyId).eq("statut", "active");
  const depuis = new Map<string, string>((revs ?? []).map((r: { user_id: string; activee_le: string | null }) => [r.user_id, r.activee_le]));
  return Promise.all((data ?? []).map(async p => {
    const { data: u } = await admin.auth.admin.getUserById(p.id as string);
    return { id: p.id as string, email: u?.user?.email ?? "", nom: String(p.full_name ?? ""), depuis: depuis.get(p.id as string) ?? null };
  }));
}

export async function retirerGestionnaire(companyId: string, userId: string): Promise<{ error?: string }> {
  const moi = await adminConfirme();
  if (!moi || !UUID.test(companyId) || !UUID.test(userId)) return { error: "Accès refusé. Entrez votre code à 6 chiffres puis réessayez." };
  const admin = createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (admin.from("revendications" as any) as any).update({ statut: "annulee" }).eq("company_id", companyId).eq("user_id", userId).eq("statut", "active");
  const { error } = await admin.from("profiles").update({ claimed_company_id: null }).eq("id", userId).eq("claimed_company_id", companyId);
  if (error) return { error: "L'opération a échoué. Réessayez." };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (admin.from("journal_admin" as any) as any).insert({ admin_id: moi, action: "gestionnaires.retirer", cible: userId, details: { company_id: companyId }, origine: "service_role" });
  revaliderPage(`/admin/company/${companyId}`);
  return {};
}
