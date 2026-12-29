import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

import { redirect } from "next/navigation";
import Link from "next/link";
import { getUser, createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminTitre } from "./AdminTitre";
import { AdminCompanyList } from "./AdminCompanyList";
import { Plus, Users, Inbox, Building2 } from "lucide-react";
import type { CompanyAdmin } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [user, supabase] = await Promise.all([getUser(), createClient()]);
  if (!user) redirect("/api/auth/signout?next=/login");

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") redirect("/explore");

  const adminClient = createAdminClient();
  const [{ count: userCount }, { count: pendingClaims }] = await Promise.all([
    adminClient.from("profiles").select("*", { count: "exact", head: true }),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (adminClient.from("revendications" as any) as any).select("id", { count: "exact", head: true }).eq("statut", "en_attente"),
  ]);

  // Fetch all companies in batches to bypass PostgREST max-rows limit
  const allCompanies: CompanyAdmin[] = [];
  const BATCH = 1000;
  let from = 0;
  while (true) {
    const { data } = await adminClient
      .from("companies")
      .select("*")
      .order("sector", { ascending: true })
      .order("name", { ascending: true })
      .range(from, from + BATCH - 1);
    if (!data || data.length === 0) break;
    allCompanies.push(...(data as CompanyAdmin[]));
    if (data.length < BATCH) break;
    from += BATCH;
  }

  const list = allCompanies;

  return (
    <main className="admin-page" style={{ maxWidth: 1100 }}>
      <AdminTitre
        titre="Entreprises"
        texte={`${list.length} fiches`}
        action={<Link href="/admin/company/new" className="btn btn-encre btn-sm" style={{ display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}><Plus size={15} aria-hidden="true" /> Ajouter une entreprise</Link>}
      />

      {/* Les chiffres du moment, chacun mène à sa section. */}
      <div className="admin-chiffres">
        {[
          { icon: <Building2 size={16} color="var(--brand)" />, value: list.length, label: "Entreprises", href: "#liste", color: "#6e56cf" },
          { icon: <Users size={16} color="#10b981" />, value: userCount ?? 0, label: "Utilisateurs", href: "/admin/utilisateurs", color: "#10b981" },
          { icon: <Inbox size={16} color="#ef4444" />, value: pendingClaims ?? 0, label: "Demandes en attente", href: "/admin/revendications", color: "#ef4444" },
        ].map(({ icon, value, label, href, color }) => (
          <Link key={label} href={href} className="admin-chiffre">
            <span style={{ width: 36, height: 36, borderRadius: 10, background: `${color}18`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{icon}</span>
            <span>
              <span style={{ display: "block", fontSize: 22, fontWeight: 850, color: "var(--text)", letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>{value}</span>
              <span style={{ display: "block", fontSize: 12.5, color: "var(--text-muted)" }}>{label}</span>
            </span>
          </Link>
        ))}
      </div>

      <div id="liste">
        <AdminCompanyList companies={list} />
      </div>
    </main>
  );
}
