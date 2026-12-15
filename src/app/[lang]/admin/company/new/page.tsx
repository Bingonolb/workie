import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin · Nouvelle entreprise", robots: { index: false, follow: false } };

import { redirect } from "next/navigation";
import Link from "next/link";
import { getUser, createClient } from "@/lib/supabase/server";
import { AdminTitre } from "../../AdminTitre";
import { AdminNewCompanyForm } from "./AdminNewCompanyForm";
import { ArrowLeft } from "lucide-react";
import { SECTOR_COLORS } from "@/lib/types";

export default async function AdminNewCompanyPage() {
  const [user, supabase] = await Promise.all([getUser(), createClient()]);
  if (!user) redirect("/api/auth/signout?next=/login");

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") redirect("/explore");

  const { data: sectorRows } = await supabase.from("companies").select("sector").not("sector", "is", null);
  const dbSectors = sectorRows?.map(r => r.sector as string).filter(Boolean) ?? [];
  const allSectors = [...new Set([...Object.keys(SECTOR_COLORS), ...dbSectors])].sort();

  return (
    <main className="admin-page" style={{ maxWidth: 800 }}>
      <Link href="/admin" className="admin-retour"><ArrowLeft size={14} aria-hidden="true" /> Toutes les entreprises</Link>
      <AdminTitre titre="Ajouter une entreprise" texte="Créer une nouvelle fiche" />
      <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 18 }} className="admin-fiche-carte">
        <AdminNewCompanyForm sectors={allSectors} />
      </div>
    </main>
  );
}
