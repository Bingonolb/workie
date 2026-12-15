import type { Metadata } from "next";
import { AdminTitre } from "../AdminTitre";
import { getReports } from "@/lib/actions/reports";
import { ListeSignalements } from "./ListeSignalements";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Signalements", robots: { index: false, follow: false } };

export default async function PageSignalements() {
  const { reports, error } = await getReports();
  return (
    <main className="admin-page" style={{ maxWidth: 1100 }}>
      <AdminTitre titre="Signalements" texte={<>Ce que les visiteurs signalent depuis le menu « ⋯ » des fiches et depuis les publicités. Les demandes en attente sont en haut.</>} />
      {error ? <p role="alert">{error}</p> : <ListeSignalements signalements={reports ?? []} />}
    </main>
  );
}
