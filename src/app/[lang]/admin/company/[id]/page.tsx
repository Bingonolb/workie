import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin · Modifier une entreprise", robots: { index: false, follow: false } };

import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { getUser, createClient } from "@/lib/supabase/server";
import { Navbar } from "@/components/Navbar";
import { AdminCompanyForm } from "./AdminCompanyForm";
import { ArrowLeft, ExternalLink, Shield } from "lucide-react";
import { SECTOR_COLORS } from "@/lib/types";
import type { Company } from "@/lib/types";
import { urlFiche } from "@/lib/urlFiche";

export default async function AdminEditCompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [user, supabase] = await Promise.all([getUser(), createClient()]);
  if (!user) redirect("/api/auth/signout?next=/login");

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") redirect("/explore");

  const [{ data }, { data: sectorRows }] = await Promise.all([
    supabase.from("companies").select("*").eq("id", id).maybeSingle(),
    supabase.from("companies").select("sector").not("sector", "is", null),
  ]);
  if (!data) notFound();
  const company = data as Company;

  /*
   * Les deux fiches voisines, dans l'ordre du panel : secteur, puis nom.
   *
   * Reprendre le catalogue fiche par fiche obligeait a repasser par le panel
   * entre chaque, et la liste y repart du debut : on perdait sa place a chaque
   * aller-retour. L'ordre doit etre celui de la liste qu'on descend, sans quoi
   * la fiche suivante arrive d'un autre secteur.
   *
   * Le calcul est fait en base : une comparaison sur deux colonnes exprimee en
   * filtres PostgREST demanderait de citer des valeurs qui contiennent des
   * virgules et des esperluettes, et une citation ratee renverrait la mauvaise
   * voisine en silence.
   */
  const { data: voisines } = await supabase.rpc("voisines_fiche", { p_id: id });
  const v = voisines?.[0];
  const avant = v?.prev_id ? { id: v.prev_id, name: v.prev_name ?? "" } : null;
  const apres = v?.next_id ? { id: v.next_id, name: v.next_name ?? "" } : null;

  const dbSectors = sectorRows?.map(r => r.sector as string).filter(Boolean) ?? [];
  const allSectors = [...new Set([...Object.keys(SECTOR_COLORS), ...dbSectors])].sort();

  return (
    <div style={{ minHeight: "100dvh", background: "var(--bg)" }}>
      <Navbar />
      <main className="admin-page admin-fiche" style={{ maxWidth: 1080 }}>

        <Link href="/admin" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--text-muted)", textDecoration: "none", marginBottom: 24 }}>
          <ArrowLeft size={14} aria-hidden="true" /> Retour au panel
        </Link>

        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 32 }}>
          <div style={{ width: 36, height: 36, borderRadius: 8, background: "rgba(139,92,246,0.15)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Shield size={16} color="#8b5cf6" />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 style={{ fontSize: 22, fontWeight: 900, color: "var(--text)", letterSpacing: "-0.03em" }}>
              {company.name}
            </h1>
            <p style={{ fontSize: 12, color: "var(--text-muted)" }}>Modifier les informations</p>
          </div>
          <a
            href={urlFiche(company)}
            target="_blank"
            rel="noopener"
            className="btn-clair btn-sm"
            style={{ display: "inline-flex", alignItems: "center", gap: 6, flexShrink: 0, textDecoration: "none" }}
          >
            Voir la fiche <ExternalLink size={14} aria-hidden="true" />
          </a>
        </div>

        <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 18 }} className="admin-fiche-carte">
          <AdminCompanyForm key={company.id} company={company} sectors={allSectors} precedente={avant ?? null} suivante={apres ?? null} />
        </div>

      </main>
    </div>
  );
}
