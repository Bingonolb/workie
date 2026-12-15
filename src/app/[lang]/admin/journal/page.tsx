import type { Metadata } from "next";
import { AdminTitre } from "../AdminTitre";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Journal", robots: { index: false, follow: false } };

type Ligne = { id: number; quand: string; action: string; cible: string | null; details: Record<string, unknown> | null; origine: string | null };

const LIBELLES: Record<string, string> = {
  "companies.insert": "Fiche créée",
  "companies.update": "Fiche modifiée",
  "companies.delete": "Fiche supprimée",
  "secteurs_en_ligne.insert": "Catégorie mise en ligne",
  "secteurs_en_ligne.delete": "Catégorie retirée",
  "company_claims.update": "Revendication traitée",
  "profiles.update": "Droits d'un compte modifiés",
  "ad_campaigns.update": "Statut d'une campagne modifié",
  "utilisateurs.bloquer": "Compte bloqué",
  "utilisateurs.debloquer": "Compte débloqué",
  "revendications.insert": "Demande d'entreprise reçue",
  "revendications.update": "Demande d'entreprise traitée",
  "revendications.delete": "Demande d'entreprise supprimée",
};

const ORIGINES: Record<string, string> = {
  service_role: "Admin (site)",
  authenticated: "Compte connecté",
  postgres: "Maintenance (base)",
};

function resume(l: Ligne): string {
  if (!l.details) return "";
  if (l.action.endsWith(".update")) {
    return Object.keys(l.details).join(", ");
  }
  return "";
}

/** Journal des actions d'administration : qui a fait quoi, et quand. */
export default async function Journal() {
  const supabase = await createClient();
  // Table hors des types générés.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (supabase.from("journal_admin" as any) as any)
    .select("id, quand, action, cible, details, origine")
    .order("quand", { ascending: false })
    .limit(300);
  const lignes = (data ?? []) as Ligne[];

  return (
    <main className="admin-page" style={{ maxWidth: 1100 }}>
      <AdminTitre titre="Journal des actions" texte={<>Les 300 dernières modifications de fiches, de catégories, de droits de comptes et de campagnes.</>} />
      {lignes.length === 0 ? (
        <p style={{ color: "var(--text-muted)" }}>Aucune action enregistrée pour l&apos;instant.</p>
      ) : (
        <div style={{ overflowX: "auto", border: "1px solid var(--border)", borderRadius: 14, background: "var(--surface)" }}>
          <table className="admin-tableau">
            <thead>
              <tr style={{ textAlign: "left", color: "var(--text-muted)" }}>
                {["Quand", "Action", "Concerne", "Champs", "Par"].map(t => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lignes.map(l => (
                <tr key={l.id}>
                  <td style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", color: "var(--text-muted)" }}>
                    {new Date(l.quand).toLocaleString("fr-CH", { timeZone: "Europe/Zurich", dateStyle: "short", timeStyle: "short" })}
                  </td>
                  <td style={{ whiteSpace: "nowrap", fontWeight: 600 }}>{LIBELLES[l.action] ?? l.action}</td>
                  <td data-libelle="Concerne">{l.cible}</td>
                  <td data-libelle="Champs" style={{ color: "var(--text-muted)" }}>{resume(l)}</td>
                  <td data-libelle="Par" style={{ whiteSpace: "nowrap", color: "var(--text-muted)" }}>{ORIGINES[l.origine ?? ""] ?? l.origine}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
