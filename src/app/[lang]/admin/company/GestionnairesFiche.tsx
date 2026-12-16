"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { retirerGestionnaire, type Gestionnaire } from "@/lib/actions/gestionnairesAdmin";

/** Admin : les comptes qui gèrent la fiche, et le retrait d'accès d'une personne partie. */
export function GestionnairesFiche({ companyId, gens }: { companyId: string; gens: Gestionnaire[] }) {
  const router = useRouter();
  const [confirmer, setConfirmer] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  if (!gens.length) return null;
  const retirer = (id: string) => demarrer(async () => {
    setErreur(null);
    const r = await retirerGestionnaire(companyId, id);
    if (r.error) { setErreur(r.error); return; }
    setConfirmer(null);
    router.refresh();
  });
  return (
    <section className="gf">
      <p className="gf-titre">Comptes qui gèrent la fiche</p>
      <ul>
        {gens.map(g => (
          <li key={g.id}>
            <div style={{ minWidth: 0 }}>
              <p className="gf-nom">{g.nom || g.email}</p>
              <p className="gf-sous">{g.email}{g.depuis ? ` · depuis le ${new Date(g.depuis).toLocaleDateString("fr-CH")}` : ""}</p>
            </div>
            {confirmer === g.id ? (
              <div className="gf-actions">
                <button type="button" className="btn btn-encre" disabled={enCours} onClick={() => retirer(g.id)}>Oui, retirer l&apos;accès</button>
                <button type="button" className="btn btn-fantome" disabled={enCours} onClick={() => setConfirmer(null)}>Annuler</button>
              </div>
            ) : (
              <button type="button" className="gf-lien" onClick={() => setConfirmer(g.id)}>Retirer l&apos;accès</button>
            )}
          </li>
        ))}
      </ul>
      {confirmer && <p className="gf-sous">Cette personne perd l&apos;espace entreprise, les candidatures et les CV tout de suite. L&apos;abonnement continue.</p>}
      {erreur && <p role="alert" style={{ color: "#ef4444", fontSize: 13, margin: 0 }}>{erreur}</p>}
      <style>{`
        .gf { display: grid; gap: 10px; padding: 16px 20px; border-radius: 16px; border: 1px solid var(--border); background: var(--surface); margin-bottom: 16px; }
        .gf-titre { font-weight: 750; font-size: 14.5px; margin: 0; }
        .gf ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
        .gf li { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
        .gf-nom { font-size: 14px; font-weight: 650; margin: 0; overflow-wrap: anywhere; }
        .gf-sous { font-size: 12.5px; color: var(--text-muted); margin: 0; overflow-wrap: anywhere; }
        .gf-actions { display: flex; gap: 8px; flex-wrap: wrap; }
        .gf-actions .btn { min-height: 48px; }
        .gf-lien { min-height: 48px; background: none; border: none; padding: 0; font: inherit; font-size: 13.5px; color: #ef4444; text-decoration: underline; cursor: pointer; }
      `}</style>
    </section>
  );
}
