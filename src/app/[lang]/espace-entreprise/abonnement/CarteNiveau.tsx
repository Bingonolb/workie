"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Inbox } from "lucide-react";
import { useT, useLangue } from "@/i18n/FournisseurLangue";
import { changerNiveau } from "@/lib/actions/niveauAbonnement";
import { PRO_MAX, prixChf, type Formule, type Niveau } from "@/lib/tarifs";

/**
 * Pro ou Pro Max, dans l'écran Abonnement. Passer à Pro Max se confirme en
 * voyant le montant encaissé aujourd'hui ; revenir à Pro est un simple lien,
 * confirmé lui aussi : on ne pousse pas le doigt vers ce qui retire un service.
 */
type Props = { niveau: Niveau; formule: Formule; pilote: boolean; aPayer: number | null; prorata: number; finLe: string | null; sansOffre: boolean; modifiable: boolean };

export function CarteNiveau({ niveau, formule, pilote, aPayer, prorata, finLe, sansOffre, modifiable }: Props) {
  const t = useT();
  const langue = useLangue();
  const router = useRouter();
  const [confirmer, setConfirmer] = useState<Niveau | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [enCours, demarrer] = useTransition();
  const prix = t(formule === "annuel" ? "niveau.prixAn" : "niveau.prixMois", { prix: prixChf(PRO_MAX[formule].chf) });

  const changer = (vers: Niveau) => demarrer(async () => {
    setMessage(null);
    const r = await changerNiveau(vers, prorata);
    if (r.error) { setMessage({ ok: false, texte: r.error }); return; }
    setConfirmer(null);
    setMessage({ ok: true, texte: t(vers === "pro_max" ? "niveau.ok" : "niveau.okPro") });
    router.refresh();
  });

  const actif = niveau === "pro_max" || pilote;

  return (
    <section className="carte-espace" style={{ maxWidth: 680 }}>
      <div className="carte-titre">
        <h2>{t("niveau.titre")}</h2>
        <span className={`cn-pastille${actif ? " max" : ""}`}>{pilote && niveau !== "pro_max" ? t("niveau.pilote") : actif ? t("niveau.proMax") : t("niveau.pro")}</span>
      </div>
      <div style={{ padding: "4px 22px 22px", display: "grid", gap: 14 }}>
        {actif ? (
          <>
            <p className="cn-texte">{pilote && niveau !== "pro_max" ? t("niveau.piloteTexte") : t("niveau.actifTexte")}</p>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 18px" }}>
              <Link href="/espace-entreprise/candidatures" className="btn btn-clair btn-sm cn-btn"><Inbox size={15} aria-hidden="true" /> {t("niveau.voirCandidatures")}</Link>
              {niveau === "pro_max" && modifiable && confirmer !== "pro" && (
                <button type="button" className="cn-lien" disabled={enCours} onClick={() => { setMessage(null); setConfirmer("pro"); }}>{t("niveau.revenir")}</button>
              )}
            </div>
            {confirmer === "pro" && (
              <div className="cn-confirme">
                <p className="cn-texte" style={{ color: "var(--text)" }}><strong>{t("niveau.revenirTitre")}</strong> {pilote ? t("niveau.revenirPilote") : t("niveau.revenirConfirmer")}</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                  <button type="button" className="btn btn-encre cn-btn" disabled={enCours} onClick={() => changer("pro")}>{t("niveau.revenirOui")}</button>
                  <button type="button" className="btn btn-fantome cn-btn" disabled={enCours} onClick={() => setConfirmer(null)}>{t("niveau.annuler")}</button>
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <div>
              <h3 className="cn-titre">{t("niveau.passerTitre")}</h3>
              <p className="cn-texte">{t("niveau.passerTexte")}</p>
            </div>
            <ul className="cn-points">
              {(["formules.lPostuler", "formules.lCv", "formules.lSuivi"] as const).map(k => <li key={k}><Check size={16} strokeWidth={2.6} aria-hidden="true" />{t(k)}</li>)}
            </ul>
            {finLe ? (
              <p className="cn-prix">{t("niveau.resilie", { date: new Date(finLe).toLocaleDateString(langue === "de" ? "de-CH" : "fr-CH", { day: "numeric", month: "long", year: "numeric" }) })}</p>
            ) : sansOffre ? (
              <>
                <p className="cn-prix">{t("niveau.sansOffre")}</p>
                <Link href="/espace-entreprise/offres" className="btn btn-encre cn-btn" style={{ justifySelf: "start" }}>{t("niveau.publierOffre")}</Link>
              </>
            ) : !modifiable ? (
              <p className="cn-prix">{t("niveau.eIndispo")}</p>
            ) : (<>
            <p className="cn-prix">{aPayer !== null ? t("niveau.aPayer", { montant: prixChf(aPayer), prix }) : t("niveau.aPayerInconnu", { prix })}</p>
            {confirmer === "pro_max" ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                <button type="button" className="btn btn-marque cn-btn" disabled={enCours} onClick={() => changer("pro_max")}>
                  {aPayer !== null ? t("niveau.confirmer", { montant: prixChf(aPayer) }) : t("niveau.confirmerSans")}
                </button>
                <button type="button" className="btn btn-fantome cn-btn" disabled={enCours} onClick={() => setConfirmer(null)}>{t("niveau.annuler")}</button>
              </div>
            ) : (
              <button type="button" className="btn btn-encre cn-btn" style={{ justifySelf: "start" }} onClick={() => { setMessage(null); setConfirmer("pro_max"); }}>{t("niveau.passer")}</button>
            )}
            </>)}
          </>
        )}
        {message && <p role={message.ok ? "status" : "alert"} className="cn-message" style={{ color: message.ok ? "var(--text)" : "#ef4444" }}>{message.texte}</p>}
      </div>
      <style>{`
        .cn-pastille { font-size: 12px; font-weight: 750; padding: 3px 10px; border-radius: 999px; background: var(--surface2); color: var(--text); }
        .cn-pastille.max { background: color-mix(in srgb, var(--brand) 14%, transparent); color: var(--brand); }
        .cn-titre { font-size: 16px; font-weight: 800; margin: 0 0 4px; }
        .cn-texte { font-size: 14px; line-height: 1.6; color: var(--text-muted); margin: 0; max-width: 62ch; }
        .cn-points { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
        .cn-points li { display: flex; gap: 9px; font-size: 14px; line-height: 1.45; }
        .cn-points svg { flex-shrink: 0; margin-top: 2px; color: var(--brand); }
        .cn-prix { font-size: 13.5px; line-height: 1.55; margin: 0; padding: 10px 12px; border-radius: 10px; background: var(--surface2); }
        .cn-btn { min-height: 48px; display: inline-flex; align-items: center; gap: 7px; text-decoration: none; }
        .cn-lien { min-height: 48px; background: none; border: none; padding: 0; font: inherit; font-size: 13.5px; color: var(--text-muted); text-decoration: underline; cursor: pointer; }
        .cn-lien:hover { color: var(--text); }
        .cn-message { font-size: 13.5px; margin: 0; }
        .cn-confirme { display: grid; gap: 10px; padding: 14px; border-radius: 12px; border: 1px solid var(--border); }
      `}</style>
    </section>
  );
}
