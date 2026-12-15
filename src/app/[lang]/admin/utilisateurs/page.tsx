import type { Metadata } from "next";
import { AdminTitre } from "../AdminTitre";
import { listerUtilisateurs } from "@/lib/actions/utilisateurs";
import { ListeUtilisateurs } from "./ListeUtilisateurs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Utilisateurs", robots: { index: false, follow: false } };

export default async function PageUtilisateurs() {
  const { utilisateurs, error } = await listerUtilisateurs();
  return (
    <main className="admin-page" style={{ maxWidth: 1100 }}>
      <AdminTitre titre="Utilisateurs" texte={<>Les comptes inscrits, sans leur activité. Un compte bloqué ne peut plus se connecter. Chaque blocage est inscrit au journal avec son motif.</>} />
      {error ? <p role="alert">{error}</p> : <ListeUtilisateurs utilisateurs={utilisateurs ?? []} />}
    </main>
  );
}
