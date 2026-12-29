import { createAdminClient } from "@/lib/supabase/admin";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin · Modifier une entreprise", robots: { index: false, follow: false } };

import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { getUser, createClient } from "@/lib/supabase/server";
import { AdminTitre } from "../../AdminTitre";
import { ReceptionCandidatures } from "../ReceptionCandidatures";
import { GestionnairesFiche } from "../GestionnairesFiche";
import { gestionnairesFiche } from "@/lib/actions/gestionnairesAdmin";
import { candidaturesOuvertes } from "@/lib/ouverture";
import { AdminCompanyForm } from "./AdminCompanyForm";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { SECTOR_COLORS } from "@/lib/types";
import type { CompanyAdmin } from "@/lib/types";
import { urlFiche } from "@/lib/urlFiche";

export default async function AdminEditCompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [user, supabase] = await Promise.all([getUser(), createClient()]);
  if (!user) redirect("/api/auth/signout?next=/login");

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") redirect("/explore");

  const [{ data }, { data: sectorRows }] = await Promise.all([
    createAdminClient().from("companies").select("*").eq("id", id).maybeSingle(),
    supabase.from("companies").select("sector").not("sector", "is", null),
  ]);
  if (!data) notFound();
  const company = data as CompanyAdmin;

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

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: ligne } = candidaturesOuvertes ? await (createAdminClient().from("candidatures_ouvertes" as any) as any).select("company_id, origine").eq("company_id", company.id).maybeSingle() : { data: null };
  const pilote = !!ligne;
  const gens = (await gestionnairesFiche(company.id)) ?? [];
  const paye = ligne?.origine === "abonnement";

  return (
    <main className="admin-page admin-fiche" style={{ maxWidth: 1080 }}>
      <Link href="/admin" className="admin-retour"><ArrowLeft size={14} aria-hidden="true" /> Toutes les entreprises</Link>
      <AdminTitre
        titre={company.name}
        texte="Modifier les informations de la fiche"
        action={
          <a href={urlFiche(company)} target="_blank" rel="noopener" className="btn btn-clair btn-sm" style={{ display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}>
            Voir la fiche <ExternalLink size={14} aria-hidden="true" />
          </a>
        }
      />
      {candidaturesOuvertes && <ReceptionCandidatures key={company.id} companyId={company.id} ouverte={pilote} paye={paye} />}
      <GestionnairesFiche key={`g-${company.id}`} companyId={company.id} gens={gens} />
      <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 18 }} className="admin-fiche-carte">
        <AdminCompanyForm key={company.id} company={company} sectors={allSectors} precedente={avant ?? null} suivante={apres ?? null} />
      </div>
    </main>
  );
}
