import type { Metadata } from "next";
import { AdminTitre } from "../AdminTitre";
import { listerRevendications } from "@/lib/actions/revendicationsAdmin";
import { ListeRevendications } from "./ListeRevendications";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Revendications", robots: { index: false, follow: false } };

export default async function PageRevendications() {
  const { demandes, error } = await listerRevendications();
  return (
    <main className="admin-page" style={{ maxWidth: 1100 }}>
      <AdminTitre titre="Demandes" texte={<>Les demandes avec une adresse du domaine officiel se vérifient seules par code. Celles-ci attendent votre décision :
        une fois acceptée, la personne reçoit un e-mail pour activer l&apos;abonnement.</>} />
      {error ? <p role="alert">{error}</p> : <ListeRevendications demandes={demandes ?? []} />}
    </main>
  );
}
