import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Motif ILIKE littéral : `%` et `_` saisis dans une adresse ne doivent jamais
 * servir de jokers (« %@acme.ch » ne doit pas trouver le compte d'un autre).
 */
export function echapperIlike(s: string): string {
  return s.replace(/[\\%_]/g, m => `\\${m}`);
}

/**
 * Le mot de passe saisi est-il celui du compte ? Sert à reprendre un compte
 * entreprise resté non confirmé : on ne le reprend que si c'est bien la même
 * personne. Jamais on n'y pose un nouveau mot de passe avant la preuve de
 * l'adresse, sinon n'importe qui connaissant l'e-mail prendrait le compte.
 *
 * Supabase refuse la connexion d'une adresse non confirmée par
 * « email_not_confirmed » seulement quand le mot de passe est juste ; un mot de
 * passe faux donne « invalid_credentials ».
 */
export async function motDePasseDuCompte(email: string, motDePasse: string): Promise<"oui" | "non" | "indisponible"> {
  const client = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const { data, error } = await client.auth.signInWithPassword({ email, password: motDePasse });
  if (!error) {
    if (data.session) await client.auth.signOut().catch(() => {});
    return "oui";
  }
  const code = (error as { code?: string }).code ?? "";
  if (code === "email_not_confirmed" || /not confirmed/i.test(error.message)) return "oui";
  if (code === "invalid_credentials") return "non";
  // Limite de débit de Supabase, panne : ni oui ni non. La personne ne doit
  // pas lire « compte existant » pour une raison qui n'a rien à voir.
  return "indisponible";
}

/** Adresse IP du visiteur, telle que la plateforme la fixe. */
export function ipVisiteur(h: Headers): string {
  return h.get("x-real-ip")?.trim() || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "inconnue";
}

/**
 * Compteurs du jour, incrémentés de façon atomique en base : des demandes
 * lancées en parallèle ne passent plus toutes le contrôle. Les tentatives
 * refusées comptent aussi. Vrai si une limite est dépassée.
 */
export async function limiteDepassee(limites: [cle: string, max: number][]): Promise<boolean> {
  const admin = createAdminClient();
  const n = await Promise.all(limites.map(([cle]) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (admin.rpc as any)("compter_envoi", { p_cle: cle }).then((r: { data: number | null; error: unknown }) => (r.error ? Infinity : Number(r.data)))));
  return n.some((x, i) => x > limites[i][1]);
}

