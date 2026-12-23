"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Inbox } from "lucide-react";
import { useT, useLangue } from "@/i18n/FournisseurLangue";
import { changerAbonnement } from "@/lib/actions/niveauAbonnement";
import { PRO_MAX, tarif, prixChf, type Formule, type Niveau } from "@/lib/tarifs";

/**
 * Pro ou Pro Max, dans l'écran Abonnement. Passer à Pro Max se confirme en
 * voyant le montant encaissé aujourd'hui ; revenir à Pro est un simple lien,
 * confirmé lui aussi : on ne pousse pas le doigt vers ce qui retire un service.
 */
type Props = { niveau: Niveau; formule: Formule; pilote: boolean; enVente: boolean; aPayer: number | null; aPayerAnnuel: number | null; prorata: number; finLe: string | null; sansOffre: boolean; modifiable: boolean };

export function CarteNiveau({ niveau, formule, pilote, enVente, aPayer, aPayerAnnuel, prorata, finLe, sansOffre, modifiable }: Props) {
  const t = useT();
  const langue = useLangue();
  const router = useRouter();
  const [confirmer, setConfirmer] = useState<Niveau | Formule | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string; lien?: string; depuis?: string } | null>(null);
  const [enCours, demarrer] = useTransition();
  const prix = t(formule === "annuel" ? "niveau.prixAn" : "niveau.prixMois", { prix: prixChf(PRO_MAX[formule].chf) });

  const autre: Formule = formule === "mensuel" ? "annuel" : "mensuel";
  const prixFormule = (f: Formule) => t(f === "annuel" ? "niveau.prixAn" : "niveau.prixMois", { prix: prixChf(tarif(niveau, f).chf) });

  const changer = (vers: { niveau?: Niveau; formule?: Formule }) => demarrer(async () => {
    setMessage(null);
    const r = await changerAbonnement(vers, prorata);
    if (r.confirmation) { setConfirmer(null); setMessage({ ok: true, texte: t("niveau.banque"), lien: r.confirmation, depuis: `${niveau}-${formule}` }); return; }
    if (r.error) { setMessage({ ok: false, texte: r.error }); router.refresh(); return; }
    setConfirmer(null);
    setMessage({ ok: true, texte: t(vers.formule ? (vers.formule === "annuel" ? "niveau.okAn" : "niveau.okMois") : vers.niveau === "pro_max" ? "niveau.ok" : "niveau.okPro") });
    router.refresh();
  });

  // La confirmation se donne dans un autre onglet : au retour, l'écran se met à jour.
  // Une fois la formule changée, le lien n'a plus lieu d'être.
  const confirmee = !!message?.lien && message.depuis !== `${niveau}-${formule}`;
  const lien = confirmee ? undefined : message?.lien;
  useEffect(() => {
    if (!lien) return;
    const revenir = () => { if (document.visibilityState === "visible") router.refresh(); };
    document.addEventListener("visibilitychange", revenir);
    return () => document.removeEventListener("visibilitychange", revenir);
  }, [lien, router]);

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
                  <button type="button" className="btn btn-encre cn-btn" disabled={enCours} onClick={() => changer({ niveau: "pro" })}>{t("niveau.revenirOui")}</button>
                  <button type="button" className="btn btn-fantome cn-btn" disabled={enCours} onClick={() => setConfirmer(null)}>{t("niveau.annuler")}</button>
                </div>
              </div>
            )}
          </>
        ) : enVente && (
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
            <p className="cn-prix">{aPayer === 0 ? t("niveau.aPayerCredit", { prix }) : aPayer !== null ? t("niveau.aPayer", { montant: prixChf(aPayer), prix }) : t("niveau.aPayerInconnu", { prix })}</p>
            {confirmer === "pro_max" ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                <button type="button" className="btn btn-marque cn-btn" disabled={enCours} onClick={() => changer({ niveau: "pro_max" })}>
                  {aPayer ? t("niveau.confirmer", { montant: prixChf(aPayer) }) : t("niveau.confirmerSans")}
                </button>
                <button type="button" className="btn btn-fantome cn-btn" disabled={enCours} onClick={() => setConfirmer(null)}>{t("niveau.annuler")}</button>
              </div>
            ) : (
              <button type="button" className="btn btn-encre cn-btn" style={{ justifySelf: "start" }} onClick={() => { setMessage(null); setConfirmer("pro_max"); }}>{t("niveau.passer")}</button>
            )}
            </>)}
          </>
        )}
        {modifiable && (
          <div className="cn-rythme">
            <div className="cn-rythme-ligne">
              <p className="cn-texte">{t("niveau.rythme", { prix: prixFormule(formule) })}</p>
              {confirmer !== autre && (
                <button type="button" className="cn-lien" disabled={enCours} onClick={() => { setMessage(null); setConfirmer(autre); }}>{t(autre === "annuel" ? "niveau.versAn" : "niveau.versMois")}</button>
              )}
            </div>
            {confirmer === autre && (
              <div className="cn-confirme">
                <p className="cn-texte" style={{ color: "var(--text)" }}>
                  {autre === "mensuel" ? t("niveau.versMoisTexte", { prix: prixFormule("mensuel") })
                    : aPayerAnnuel === 0 ? t("niveau.aPayerCredit", { prix: prixFormule("annuel") })
                    : aPayerAnnuel !== null ? t("niveau.versAnTexte", { montant: prixChf(aPayerAnnuel), prix: prixFormule("annuel") })
                    : t("niveau.versAnInconnu", { prix: prixFormule("annuel") })}
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                  <button type="button" className="btn btn-encre cn-btn" disabled={enCours} onClick={() => changer({ formule: autre })}>
                    {autre === "annuel" && aPayerAnnuel ? t("niveau.confirmer", { montant: prixChf(aPayerAnnuel) }) : t(autre === "annuel" ? "niveau.versAn" : "niveau.versMois")}
                  </button>
                  <button type="button" className="btn btn-fantome cn-btn" disabled={enCours} onClick={() => setConfirmer(null)}>{t("niveau.annuler")}</button>
                </div>
              </div>
            )}
          </div>
        )}
        {message && (
          <div role={message.ok ? "status" : "alert"} className="cn-message" style={{ color: message.ok ? "var(--text)" : "#ef4444" }}>
            <p style={{ margin: 0 }}>{confirmee ? t("niveau.banqueOk") : message.texte}</p>
            {lien && <a href={lien} target="_blank" rel="noopener noreferrer" className="btn btn-encre cn-btn" style={{ marginTop: 10 }}>{t("niveau.banqueBouton")}</a>}
          </div>
        )}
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
        .cn-rythme { display: grid; gap: 10px; padding-top: 10px; border-top: 1px solid var(--border); }
        .cn-rythme-ligne { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 18px; }
        .cn-confirme { display: grid; gap: 10px; padding: 14px; border-radius: 12px; border: 1px solid var(--border); }
      `}</style>
    </section>
  );
}
