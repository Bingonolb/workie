"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { basculerReception, chercherFichePilote, type StatsProMax } from "@/lib/actions/candidatures";
import { BoutonVueEntreprise } from "@/components/company/BoutonVueEntreprise";

const jour = (d: string | null) => d ? new Date(d).toLocaleDateString("fr-CH", { day: "numeric", month: "short", timeZone: "Europe/Zurich" }) : "—";

/** La liste des entreprises Pro Max, l'ajout d'une fiche et la fermeture. */
export function GestionPilotes({ pilotes }: { pilotes: StatsProMax["pilotes"] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [resultats, setResultats] = useState<Awaited<ReturnType<typeof chercherFichePilote>>>([]);
  const [fermer, setFermer] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const dejaPilotes = new Set(pilotes.map(p => p.id));

  useEffect(() => {
    if (q.trim().length < 2) return;
    let a_jour = true;
    const minuteur = setTimeout(() => { chercherFichePilote(q).then(r => { if (a_jour) setResultats(r); }); }, 250);
    // Une réponse lente arrivée après une frappe plus récente est ignorée.
    return () => { a_jour = false; clearTimeout(minuteur); };
  }, [q]);

  const basculer = (id: string, ouvrir: boolean) => demarrer(async () => {
    setErreur(null);
    const r = await basculerReception(id, ouvrir);
    if (r.error) { setErreur(r.error); return; }
    setFermer(null); setQ(""); setResultats([]);
    router.refresh();
  });

  return (
    <section style={{ display: "grid", gap: 14 }}>
      <div className="gp-ajout">
        <label htmlFor="gp-q" style={{ fontSize: 13.5, fontWeight: 700 }}>Ouvrir Pro Max à une entreprise</label>
        <div className="gp-champ">
          <Search size={16} aria-hidden="true" />
          <input id="gp-q" value={q} onChange={e => { setQ(e.target.value); if (e.target.value.trim().length < 2) setResultats([]); }} placeholder="Nom de la fiche" autoComplete="off" />
        </div>
        {q.trim().length >= 2 && resultats.length > 0 && (
          <ul className="gp-resultats">
            {resultats.map(r => (
              <li key={r.id}>
                <span style={{ minWidth: 0 }}>
                  <strong>{r.name}</strong>
                  <small>{[r.city, r.is_subscribed ? "abonnée Pro" : "pas d'abonnement"].filter(Boolean).join(" · ")}</small>
                </span>
                {dejaPilotes.has(r.id)
                  ? <span className="gp-deja">Déjà Pro Max</span>
                  : <button type="button" className="btn btn-encre btn-sm" disabled={enCours} onClick={() => basculer(r.id, true)}>Ouvrir</button>}
              </li>
            ))}
          </ul>
        )}
        <p className="gp-aide">Ses offres affichent alors « Postuler sur Workie », et l’onglet Candidatures s’ouvre dans son espace. Une fiche sans abonnement Pro reçoit les candidatures, mais ne peut les lire qu’une fois abonnée.</p>
      </div>

      {erreur && <p role="alert" style={{ color: "#ef4444", fontSize: 13.5, margin: 0 }}>{erreur}</p>}

      {pilotes.length === 0 ? (
        <p className="gp-vide">Aucune entreprise Pro Max pour l’instant.</p>
      ) : (
        <div className="gp-carte">
          <table className="admin-tableau">
            <thead><tr><th>Entreprise</th><th>Depuis</th><th>Candidatures</th><th>Nouvelles</th><th>Dernière</th><th>Offres</th><th>Comptes</th><th></th></tr></thead>
            <tbody>
              {pilotes.map(p => (
                <tr key={p.id}>
                  <td>
                    <Link href={`/admin/company/${p.id}`} style={{ fontWeight: 700, color: "var(--text)", textDecoration: "none" }}>{p.name}</Link>
                    {p.origine === "abonnement" ? <span className="gp-badge gp-paye">payé</span> : <span className="gp-badge">pilote</span>}
                    {!p.is_subscribed && <span className="gp-badge">sans abonnement</span>}
                  </td>
                  <td data-libelle="Depuis">{jour(p.depuis)}</td>
                  <td data-libelle="Candidatures" style={{ fontVariantNumeric: "tabular-nums" }}>{p.total}</td>
                  <td data-libelle="Nouvelles" style={{ fontVariantNumeric: "tabular-nums", fontWeight: p.nouvelles ? 700 : 400 }}>{p.nouvelles}</td>
                  <td data-libelle="Dernière">{jour(p.derniere)}</td>
                  <td data-libelle="Offres en ligne" style={{ fontVariantNumeric: "tabular-nums" }}>{p.offres}</td>
                  <td data-libelle="Comptes" style={{ fontVariantNumeric: "tabular-nums", color: p.gestionnaires ? undefined : "#d97706" }}>{p.gestionnaires || "aucun"}</td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    {fermer === p.id ? (
                      <span className="gp-confirmer">
                        Fermer ? Les candidatures reçues restent lisibles par l’entreprise jusqu’à leur effacement.
                        <span style={{ display: "inline-flex", gap: 6 }}>
                          <button type="button" className="btn btn-encre btn-sm" disabled={enCours} onClick={() => basculer(p.id, false)}>Fermer</button>
                          <button type="button" className="btn btn-fantome btn-sm" onClick={() => setFermer(null)}>Annuler</button>
                        </span>
                      </span>
                    ) : (
                      <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                        <BoutonVueEntreprise companyId={p.id} variante="clair" />
                        {p.origine === "pilote" && <button type="button" className="gp-lien" onClick={() => setFermer(p.id)}>Fermer</button>}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <style>{`
        .gp-ajout { display: grid; gap: 8px; background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 16px; }
        .gp-champ { display: flex; align-items: center; gap: 8px; padding: 0 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface2); color: var(--text-muted); max-width: 440px; }
        .gp-champ input { flex: 1; min-width: 0; border: none; background: none; padding: 11px 0; font: inherit; font-size: 15px; color: var(--text); outline: none; }
        .gp-champ:focus-within { outline: 2px solid var(--brand); outline-offset: 1px; }
        .gp-resultats { list-style: none; margin: 0; padding: 0; max-width: 560px; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
        .gp-resultats li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; }
        .gp-resultats li + li { border-top: 1px solid var(--border); }
        .gp-resultats strong { display: block; font-size: 14px; }
        .gp-resultats small { display: block; font-size: 12.5px; color: var(--text-muted); }
        .gp-deja { font-size: 12.5px; color: var(--text-muted); white-space: nowrap; }
        .gp-aide { font-size: 12.5px; color: var(--text-muted); margin: 0; line-height: 1.5; max-width: 70ch; }
        .gp-vide { color: var(--text-muted); font-size: 14px; margin: 8px 0; }
        .gp-carte { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; overflow: hidden; }
        .gp-badge { display: inline-block; margin-left: 8px; font-size: 11px; font-weight: 700; color: #b45309; background: rgba(245,158,11,.14); padding: 2px 7px; border-radius: 6px; vertical-align: 1px; }
        .gp-badge.gp-paye { color: #047857; background: rgba(16,185,129,.14); }
        .gp-lien { display: inline-flex; align-items: center; min-height: 48px; background: none; border: none; padding: 0 6px; color: var(--text-muted); text-decoration: underline; cursor: pointer; font: inherit; font-size: 13px; }
        .gp-lien:hover { color: #ef4444; }
        .gp-confirmer { display: inline-grid; gap: 6px; justify-items: end; white-space: normal; font-size: 12.5px; color: var(--text-muted); max-width: 300px; text-align: right; }
        @media (max-width: 768px) { .gp-confirmer { justify-items: start; text-align: left; } }
      `}</style>
    </section>
  );
}
