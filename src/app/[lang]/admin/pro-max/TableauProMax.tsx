import type { StatsProMax } from "@/lib/actions/candidatures";
import { AdminTitre } from "../AdminTitre";
import { GestionPilotes } from "./GestionPilotes";

const taille = (o: number) => o < 1024 * 1024 ? `${Math.round(o / 1024)} Ko` : `${(o / 1024 / 1024).toFixed(1)} Mo`;
const jour = (d: string | null) => d ? new Date(d).toLocaleDateString("fr-CH", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Zurich" }) : "—";

/** L'affichage de la page Pro Max, séparé de la lecture des chiffres. */
export function TableauProMax({ s }: { s: StatsProMax }) {
  const enCours = (s.parEtape.recue ?? 0) + (s.parEtape.examen ?? 0) + (s.parEtape.entretien ?? 0);
  const prochaine = s.plusAncienne ? new Date(new Date(s.plusAncienne).getTime() + 183 * 24 * 3600 * 1000).toISOString() : null;
  const alertes = [
    s.orphelins > 0 && `${s.orphelins} fichier${s.orphelins > 1 ? "s" : ""} sans candidature : effacé${s.orphelins > 1 ? "s" : ""} cette nuit par le nettoyage automatique.`,
    s.sansFichier > 0 && `${s.sansFichier} candidature${s.sansFichier > 1 ? "s" : ""} sans CV dans le stockage : à vérifier.`,
  ].filter(Boolean) as string[];

  return (
    <main className="admin-page" style={{ maxWidth: 1100 }}>
      <AdminTitre titre="Pro Max" texte="Les entreprises qui reçoivent les candidatures sur Workie, et les CV qu'elles détiennent. Les documents ne s'ouvrent jamais d'ici." />

      <div className="pm-chiffres">
        <div className="pm-chiffre"><strong>{s.pilotes.length}</strong><span>entreprise{s.pilotes.length > 1 ? "s" : ""} Pro Max</span></div>
        <div className="pm-chiffre"><strong>{s.candidatures}</strong><span>candidature{s.candidatures > 1 ? "s" : ""}, dont {s.semaine} cette semaine</span></div>
        <div className="pm-chiffre"><strong>{s.fichiers}</strong><span>CV et lettres stockés ({taille(s.octets)}), dont {s.lettres} lettre{s.lettres > 1 ? "s" : ""}</span></div>
        <div className="pm-chiffre"><strong>{s.lectures}</strong><span>ouverture{s.lectures > 1 ? "s" : ""} de documents par les entreprises sur 7 jours</span></div>
      </div>

      <div className="pm-bande">
        <span>En cours : <strong>{enCours}</strong></span>
        <span>Retenues : <strong>{s.parEtape.retenue ?? 0}</strong></span>
        <span>Non retenues : <strong>{s.parEtape.non_retenue ?? 0}</strong></span>
        <span>Prochain effacement automatique : <strong>{jour(prochaine)}</strong></span>
      </div>

      {alertes.length > 0 && (
        <div className="pm-alerte" role="status">{alertes.map(a => <p key={a}>{a}</p>)}</div>
      )}

      <GestionPilotes pilotes={s.pilotes} />

      <style>{`
        .pm-chiffres { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 12px; }
        .pm-chiffre { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 14px 16px; display: grid; gap: 4px; }
        .pm-chiffre strong { font-size: 26px; font-weight: 850; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
        .pm-chiffre span { font-size: 12.5px; color: var(--text-muted); line-height: 1.4; }
        .pm-bande { display: flex; flex-wrap: wrap; gap: 8px 22px; font-size: 13px; color: var(--text-muted); padding: 12px 16px; border-radius: 12px; background: var(--surface2); margin-bottom: 24px; }
        .pm-bande strong { color: var(--text); font-variant-numeric: tabular-nums; }
        .pm-alerte { border: 1px solid rgba(245,158,11,.4); background: rgba(245,158,11,.08); border-radius: 12px; padding: 12px 16px; margin-bottom: 24px; font-size: 13.5px; }
        .pm-alerte p { margin: 0; } .pm-alerte p + p { margin-top: 4px; }
        @media (max-width: 860px) { .pm-chiffres { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
      `}</style>
    </main>
  );
}
