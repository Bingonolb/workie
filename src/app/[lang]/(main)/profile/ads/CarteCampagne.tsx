import Link from "next/link";
import Image from "next/image";
import { Copy, RotateCcw, AlertTriangle } from "lucide-react";
import type { AdCampaign } from "@/lib/actions/ads";
import { publiciteOuverte } from "@/lib/ouverture";
import { PayUserCampaignButton } from "./PayUserCampaignButton";
import { DeleteCampaignButton } from "./DeleteCampaignButton";
import { SilhouetteFormat } from "@/components/ads/SilhouetteFormat";
import { budgetPct, estExpiree, joursRestants, jour, etat } from "./etat";
import type { Traduire } from "@/i18n/traduire";

/**
 * Une campagne dans la liste.
 *
 * La suppression arrive en propriete plutot que d'etre importee ici : le
 * composant se rend alors sans session ni base, ce qui permet de regarder
 * chaque etat, expiree impayee, payable, diffusee, sans se connecter.
 */
export function CarteCampagne({
  c,
  onDelete,
  t,
  langue,
}: {
  c: AdCampaign;
  onDelete: (id: string) => Promise<{ error?: string }>;
  t: Traduire;
  langue: string;
}) {
    const e = etat(c, t);
    const loc = langue === "de" ? "de-CH" : "fr-CH";
    const depense = Number(c.spent_chf);
    const pct = budgetPct(depense, Number(c.total_budget_chf));
    const expiree = estExpiree(c.end_date);
    const restants = joursRestants(c.end_date, t);
    // Relancer : une campagne jamais payée dont les dates sont passées, et une
  // campagne qui a fini sa diffusion. Dans les deux cas il n'y a plus rien à
  // faire sur celle-ci, et tout à refaire sur la suivante.
  const aRelancer = c.status === "completed" || (expiree && c.status === "payment_pending");
    const vues = Number(c.impression_count);
    const clics = Number(c.click_count);

    return (
      <div key={c.id} className="pub-carte" style={{ position: "relative", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, overflow: "hidden" }}>
      <style>{`
        @media (max-width: 560px) {
          /* La vignette cede la largeur au texte : soixante-douze pixels
             suffisent a reconnaitre un visuel deja choisi par son auteur. */
          .pub-carte-vignette { width: 72px !important; }
          .pub-carte-corps { padding: 12px 13px !important; }
          .pub-carte-meta { font-size: 11.5px !important; line-height: 1.55 !important; }
          .pub-carte-titre { font-size: 14px !important; max-width: 100% !important; }
          /* Les libelles raccourcissent avant que la rangee ne se casse. */
          .pub-carte-actions { padding: 9px 13px !important; gap: 6px !important; }
          .pub-carte-actions a, .pub-carte-actions button {
            padding-left: 10px !important; padding-right: 10px !important;
          }
        }
      `}</style>
        {/* La carte entière mène à la campagne.
            Le lien était déjà là, mais posé sous le contenu : tous
            les clics atterrissaient sur le texte, et la carte
            paraissait inerte. Il passe au-dessus, la barre
            d'actions passe au-dessus de lui. */}
        <Link href={`/profile/ads/${c.id}`} style={{ position: "absolute", inset: 0, zIndex: 1 }} aria-label={t("pubs.voirCampagne", { titre: c.headline })} />

        <div style={{ display: "flex" }}>
          <div className="pub-carte-vignette" style={{ width: 96, flexShrink: 0, background: "var(--surface2)", position: "relative", overflow: "hidden" }}>
            <Image src={c.image_url} alt="" fill sizes="96px" style={{ objectFit: "cover" }} />
            <div style={{ position: "absolute", bottom: 6, left: 6, display: "flex", background: "rgba(0,0,0,0.7)", color: "#fff", padding: "3px 6px", borderRadius: 5 }}>
              <SilhouetteFormat format={c.format === "square" ? "square" : "swipe"} taille={11} />
            </div>
          </div>

          <div className="pub-carte-corps" style={{ flex: 1, padding: "14px 16px", minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 5, flexWrap: "wrap" }}>
                  <h2 className="pub-carte-titre" style={{ fontSize: 15, fontWeight: 800, color: "var(--text)", margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 260 }}>{c.headline}</h2>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 50, background: e.bg, color: e.color, flexShrink: 0 }}>
                    {e.icon} {e.label}
                  </span>
                </div>
                {/* Une seule ligne de faits, séparés par des points
                    médians, comme les cartes d'entreprise. Le CPM
                    n'y figure plus : c'est un prix unitaire qu'on
                    ne décide pas, il a sa place dans le détail. */}
                <p className="pub-carte-meta" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  CHF {Number(c.total_budget_chf).toFixed(0)}
                  {c.start_date && <>{" · "}{c.end_date ? t("pubs.periodeAu", { du: jour(c.start_date, langue), au: jour(c.end_date, langue) }) : jour(c.start_date, langue)}</>}
                  {restants && <>{" · "}<span style={{ color: restants.urgent ? "#ef4444" : "var(--text-muted)", fontWeight: restants.urgent ? 700 : 400 }}>{restants.label}</span></>}
                </p>
              </div>

              {/* Les compteurs n'apparaissent qu'une fois la
                  campagne diffusée. « 0 vues, 0 clics » sur une
                  campagne jamais payée n'est pas un résultat,
                  c'est une conséquence mécanique. */}
              {vues > 0 && (
                <div style={{ display: "flex", gap: 16, flexShrink: 0 }}>
                  <div style={{ textAlign: "right" }}>
                    <p style={{ fontSize: 16, fontWeight: 900, color: "var(--text)", lineHeight: 1 }}>{vues.toLocaleString(loc)}</p>
                    <p style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>{t("pubs.vues")}</p>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <p style={{ fontSize: 16, fontWeight: 900, color: "var(--text)", lineHeight: 1 }}>{clics.toLocaleString(loc)}</p>
                    <p style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>{t("pubs.clics")}</p>
                  </div>
                </div>
              )}
            </div>

            {/* La barre de budget racontait trois fois la même
                chose, et un budget intact n'a rien à raconter. */}
            {depense > 0 && (
              <div style={{ marginTop: 12 }}>
                <div style={{ height: 4, borderRadius: 50, background: "var(--surface2)", overflow: "hidden", marginBottom: 5 }}>
                  <div style={{ height: "100%", width: `${pct}%`, background: pct >= 90 ? "#ef4444" : "var(--brand)", borderRadius: 50 }} />
                </div>
                <p style={{ fontSize: 11, color: "var(--text-muted)" }}>
                  {t("pubs.depenses", { depense: depense.toFixed(2), total: Number(c.total_budget_chf).toFixed(0), pct })}
                </p>
              </div>
            )}

            {c.admin_note && c.status === "rejected" && (
              <p style={{ fontSize: 11, color: "#ef4444", marginTop: 8, background: "rgba(239,68,68,0.06)", padding: "5px 10px", borderRadius: 7, display: "flex", alignItems: "flex-start", gap: 6 }}><AlertTriangle size={12} strokeWidth={2.2} aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} /> {c.admin_note}</p>
            )}
          </div>
        </div>

        <div className="pub-carte-actions" style={{ borderTop: "1px solid var(--border)", padding: "10px 16px", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", position: "relative", zIndex: 2 }}>
          {/* Payer une campagne dont les dates sont passées
              n'achèterait rien : le bouton cède la place à ce qui
              reste possible, relancer ou supprimer. */}
          {c.status === "payment_pending" && !expiree && publiciteOuverte && (
            <PayUserCampaignButton campaignId={c.id} total={Number(c.total_budget_chf)} />
          )}
          {c.status !== "payment_pending" && (
            <Link href={`/profile/ads/${c.id}`} className="btn btn-clair btn-sm">
              {t("pubs.voirStats")}
            </Link>
          )}
          {publiciteOuverte && <Link
            href={`/profile/ads/new?headline=${encodeURIComponent(c.headline)}&format=${c.format}&cta_label=${encodeURIComponent(c.cta_label)}&cta_url=${encodeURIComponent(c.cta_url)}&image=${encodeURIComponent(c.image_url)}`}
            // Relancer est l'action qu'on attend d'une campagne terminee ;
            // dupliquer n'est qu'une commodite. Le premier se donne le poids
            // d'un bouton, le second se retire.
            className={aRelancer ? "btn btn-clair btn-sm" : "btn btn-fantome btn-sm"}
          >
            {aRelancer
              ? <><RotateCcw size={11} aria-hidden="true" /> {t("pubs.relancer")}</>
              : <><Copy size={11} aria-hidden="true" /> {t("pubs.dupliquer")}</>}
          </Link>}
          {/* La suppression s'écarte du bouton de paiement plutôt que de le
              jouxter : ce sont les deux actions les plus opposées de la carte,
              et sur téléphone le pouce vise large. */}
          {(c.status === "payment_pending" || c.status === "completed" || c.status === "rejected") && (
            <span style={{ marginLeft: "auto" }}>
              <DeleteCampaignButton campaignId={c.id} onDelete={onDelete} />
            </span>
          )}
        </div>
      </div>
    );
}
