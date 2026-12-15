"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deciderRevendication, corrigerFicheProposee, renvoyerLienPaiement, type DemandeAdmin } from "@/lib/actions/revendicationsAdmin";
import { lienRegistreIde, lienZefix } from "@/lib/numeroIde";
import { CANTON_NAMES, SECTORS } from "@/lib/types";

const STATUTS: Record<string, { libelle: string; couleur: string }> = {
  en_attente: { libelle: "À valider", couleur: "#f59e0b" },
  code_envoye: { libelle: "Code envoyé", couleur: "#6b7280" },
  verifiee: { libelle: "Vérifiée, paiement en attente", couleur: "#3b82f6" },
  active: { libelle: "Abonnée", couleur: "#10b981" },
  refusee: { libelle: "Refusée", couleur: "#ef4444" },
};

const pastille = (texte: string, couleur: string) => (
  <span style={{ fontSize: 11.5, fontWeight: 700, padding: "2px 9px", borderRadius: 999, color: couleur, background: `${couleur}1f`, whiteSpace: "nowrap" }}>{texte}</span>
);
const champ: React.CSSProperties = { width: "100%", padding: "8px 10px", borderRadius: 9, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--text)", fontSize: 13.5 };
const lien: React.CSSProperties = { color: "var(--brand)", fontWeight: 600, fontSize: 12.5 };

type Fiche = NonNullable<DemandeAdmin["fiche"]>;

/** La fiche proposée, modifiable avant acceptation. */
function EditionFiche({ d, fermer }: { d: DemandeAdmin & { fiche: Fiche }; fermer: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({ name: d.fiche.name, sector: d.fiche.sector, city: d.fiche.city, canton: d.fiche.canton, website_url: d.fiche.website_url, description: d.fiche.description });
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const maj = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF(x => ({ ...x, [k]: e.target.value }));
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <input value={f.name} onChange={maj("name")} aria-label="Nom" style={champ} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 8 }}>
        <select value={f.sector} onChange={maj("sector")} aria-label="Catégorie" style={champ}>{SECTORS.map(s => <option key={s} value={s}>{s}</option>)}</select>
        <input value={f.city} onChange={maj("city")} aria-label="Ville" style={champ} />
        <select value={f.canton} onChange={maj("canton")} aria-label="Canton" style={champ}>
          {Object.keys(CANTON_NAMES).filter(c => c !== "CH").map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <input value={f.website_url} onChange={maj("website_url")} aria-label="Site" style={champ} />
      <textarea value={f.description} onChange={maj("description")} aria-label="Description" rows={5} style={{ ...champ, lineHeight: 1.5, resize: "vertical" }} />
      {erreur && <p role="alert" style={{ color: "#ef4444", fontSize: 13 }}>{erreur}</p>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button type="button" className="btn btn-fantome btn-sm" onClick={fermer}>Annuler</button>
        <button type="button" className="btn btn-encre btn-sm" disabled={enCours} onClick={() => demarrer(async () => {
          const r = await corrigerFicheProposee(d.id, f);
          if (r.error) setErreur(r.error); else { fermer(); router.refresh(); }
        })}>Enregistrer</button>
      </div>
    </div>
  );
}

export function ListeRevendications({ demandes }: { demandes: DemandeAdmin[] }) {
  const router = useRouter();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [motifs, setMotifs] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [edition, setEdition] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  const decider = (id: string, accepter: boolean) => {
    setErreur(null); setInfo(null);
    demarrer(async () => {
      const r = await deciderRevendication(id, accepter, notes[id] ?? "", accepter ? "" : motifs[id] ?? "");
      if (r.error) setErreur(r.error); else router.refresh();
    });
  };
  const relancer = (d: DemandeAdmin) => {
    setErreur(null); setInfo(null);
    demarrer(async () => {
      const r = await renvoyerLienPaiement(d.id);
      if (r.error) setErreur(r.error); else setInfo(`Lien de paiement envoyé à ${d.email_pro}.`);
    });
  };

  if (demandes.length === 0) return <p style={{ color: "var(--text-muted)" }}>Aucune demande pour l&apos;instant.</p>;

  const triees = [...demandes].sort((a, b) => Number(b.statut === "en_attente") - Number(a.statut === "en_attente"));

  return (
    <div style={{ display: "grid", gap: 12 }}>
      {erreur && <p role="alert" style={{ color: "#ef4444", fontSize: 13.5 }}>{erreur}</p>}
      {info && <p role="status" style={{ color: "#10b981", fontSize: 13.5, fontWeight: 600 }}>{info}</p>}
      {triees.map(d => {
        const s = STATUTS[d.statut] ?? { libelle: d.statut, couleur: "#6b7280" };
        const creation = !!d.fiche && !d.entreprise;
        const nom = d.entreprise?.name ?? d.fiche?.name ?? "Fiche supprimée";
        const site = d.entreprise?.website_url ?? d.fiche?.website_url ?? "";
        return (
          <div key={d.id} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 14, padding: 16, display: "grid", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
              <div style={{ minWidth: 0 }}>
                <p style={{ fontWeight: 800, fontSize: 15, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  {creation && pastille("Nouvelle entreprise", "#7c5cff")}
                  {nom}
                </p>
                <p style={{ fontSize: 12.5, color: "var(--text-muted)", display: "flex", gap: 12, flexWrap: "wrap", marginTop: 2 }}>
                  {site ? <a href={site} target="_blank" rel="noopener noreferrer" style={lien}>{site.replace(/^https?:\/\//, "")}</a> : "Site non renseigné"}
                  <a href={lienZefix(nom)} target="_blank" rel="noopener noreferrer" style={lien}>Registre du commerce (Zefix)</a>
                  {d.fiche?.ide && <a href={lienRegistreIde(d.fiche.ide)} target="_blank" rel="noopener noreferrer" style={lien}>IDE {d.fiche.ide}</a>}
                </p>
              </div>
              {pastille(s.libelle, s.couleur)}
            </div>
            <p style={{ fontSize: 13.5 }}>
              <strong>{d.prenom} {d.nom}</strong>, {d.fonction} · {d.email_pro}{d.telephone && <> · <a href={`tel:${d.telephone.replace(/[^+0-9]/g, "")}`}>{d.telephone}</a></>}
              <span style={{ color: "var(--text-muted)" }}> · {new Date(d.cree_le).toLocaleDateString("fr-CH", { timeZone: "Europe/Zurich" })}</span>
            </p>
            {/* Indices pour décider : ce sont des indices, pas des preuves. */}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {d.domaineConcorde ? pastille("E-mail du domaine du site", "#10b981") : pastille("E-mail hors du domaine du site", "#f59e0b")}
              {creation && (d.fiche?.ide ? pastille("Numéro IDE valide", "#10b981") : pastille("Sans numéro IDE", "#f59e0b"))}
              {d.categorieFermee && pastille("Catégorie pas encore en ligne : paiement bloqué", "#ef4444")}
            </div>
            {creation && d.fiche && (edition === d.id
              ? <EditionFiche d={d as DemandeAdmin & { fiche: Fiche }} fermer={() => setEdition(null)} />
              : (
                <div style={{ background: "var(--surface2)", borderRadius: 10, padding: "10px 12px", fontSize: 13.5, display: "grid", gap: 6 }}>
                  <p><strong>{d.fiche.sector}</strong> · {d.fiche.city} ({d.fiche.canton}){d.fiche.employee_range ? ` · ${d.fiche.employee_range} employés` : ""}{d.fiche.langues?.length ? ` · ${d.fiche.langues.join(", ")}` : ""}</p>
                  <p style={{ color: "var(--text-muted)", lineHeight: 1.55, whiteSpace: "pre-line" }}>{d.fiche.description}</p>
                  <p style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    Acceptée, la fiche sera créée et publiée dès le paiement de l&apos;abonnement.
                    {["en_attente", "verifiee"].includes(d.statut) && <> <button type="button" onClick={() => setEdition(d.id)} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", ...lien }}>Corriger la fiche</button></>}
                  </p>
                </div>
              ))}
            {d.statut === "en_attente" && (
              <textarea value={motifs[d.id] ?? ""} onChange={e => setMotifs(m => ({ ...m, [d.id]: e.target.value }))}
                placeholder="En cas de refus : message envoyé à l'entreprise (facultatif). Ex. « Le numéro IDE ne correspond pas à cette entreprise. »"
                aria-label="Message à l'entreprise en cas de refus" maxLength={500} rows={2}
                style={{ padding: "9px 12px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface2)", color: "var(--text)", fontSize: 13.5, resize: "vertical" }} />
            )}
            {d.statut === "en_attente" && (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <input value={notes[d.id] ?? ""} onChange={e => setNotes(n => ({ ...n, [d.id]: e.target.value }))}
                  placeholder="Note interne (facultative)" aria-label="Note interne" maxLength={300}
                  style={{ flex: "1 1 220px", padding: "9px 12px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface2)", color: "var(--text)" }} />
                <button type="button" className="btn btn-fantome" disabled={enCours} onClick={() => decider(d.id, false)}>Refuser</button>
                <button type="button" className="btn btn-encre" disabled={enCours} onClick={() => decider(d.id, true)}>Accepter</button>
              </div>
            )}
            {d.statut === "en_attente" && d.categorieFermee && (
              <p style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Acceptée maintenant, la demande attend l&apos;ouverture de la catégorie : aucun e-mail ne part. Une fois la catégorie en ligne, envoyez le lien de paiement.
              </p>
            )}
            {d.statut === "verifiee" && (
              <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                <button type="button" className="btn btn-clair btn-sm" disabled={enCours || d.categorieFermee} onClick={() => relancer(d)}>Envoyer le lien de paiement</button>
                {d.categorieFermee && <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>Disponible dès que la catégorie est en ligne.</span>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
