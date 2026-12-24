"use client";

import { useState } from "react";
import { Check, Minus, ArrowRight, Sparkles } from "lucide-react";
import { useT } from "@/i18n/FournisseurLangue";
import type { CleMessage } from "@/i18n/traduire";
import { ABONNEMENT, PRO_MAX, prixChf, type Formule } from "@/lib/tarifs";
import { candidaturesOuvertes, publicationOffres } from "@/lib/ouverture";
import { retenirNiveau } from "@/components/abonnement/ChoixNiveau";

/**
 * Les trois formules, présentées comme les grands services en ligne (Slack,
 * Netflix, Notion) : un sélecteur mensuel / annuel, trois cartes côte à côte
 * dont celle du milieu est mise en avant, puis un tableau qui compare tout.
 *
 * - Gratuit : ce que toute entreprise a déjà, sans rien faire. On le montre
 *   pour ce qu'il est : une vraie présence, pas une version au rabais.
 * - Pro : la fiche entre les mains de l'entreprise.
 * - Pro Max : les candidatures sur Workie. Montré seulement là où elles sont
 *   ouvertes (voir ouverture.ts : fermé faute d'autorisation de placement).
 *
 * Les prix viennent de `tarifs.ts`, comme ceux de la page de paiement : ce qui
 * est affiché ici est ce qui sera encaissé.
 */

type Niveau = "gratuit" | "pro" | "max";

/** Lignes du tableau : la clé de traduction, puis ce que chaque formule inclut. */
const LIGNES: { groupe: CleMessage; lignes: { cle: CleMessage; dans: Niveau[] }[] }[] = [
  { groupe: "formules.gPresence", lignes: [
    { cle: "formules.lFiche", dans: ["gratuit", "pro", "max"] },
    { cle: "formules.lOffres", dans: ["gratuit", "pro", "max"] },
    { cle: "formules.lExplorer", dans: ["gratuit", "pro", "max"] },
    { cle: "formules.lPartage", dans: ["gratuit", "pro", "max"] },
    { cle: "formules.lLangues", dans: ["gratuit", "pro", "max"] },
  ] },
  { groupe: "formules.gGestion", lignes: [
    { cle: "formules.lCompte", dans: ["pro", "max"] },
    { cle: "formules.lPerso", dans: ["pro", "max"] },
    { cle: "formules.lPhotos", dans: ["pro", "max"] },
    { cle: "formules.lBadge", dans: ["pro", "max"] },
    ...(publicationOffres ? [{ cle: "formules.lPublier" as CleMessage, dans: ["pro", "max"] as Niveau[] }] : []),
  ] },
  { groupe: "formules.gMesure", lignes: [
    { cle: "formules.lStats", dans: ["pro", "max"] },
    { cle: "formules.lTableau", dans: ["pro", "max"] },
    { cle: "formules.lCampagnes", dans: ["pro", "max"] },
  ] },
  { groupe: "formules.gRecrutement", lignes: [
    { cle: "formules.lPostuler", dans: ["max"] },
    { cle: "formules.lCv", dans: ["max"] },
    { cle: "formules.lSuivi", dans: ["max"] },
    { cle: "formules.lEquipe", dans: ["max"] },
  ] },
];

const NIVEAUX: Niveau[] = candidaturesOuvertes ? ["gratuit", "pro", "max"] : ["gratuit", "pro"];
/** Sans Pro Max, ses lignes n'ont plus de formule où se cocher. */
const VISIBLES = LIGNES.map(g => ({ ...g, lignes: g.lignes.filter(l => l.dans.some(n => NIVEAUX.includes(n))) })).filter(g => g.lignes.length > 0);

export function Formules() {
  const t = useT();
  const [periode, setPeriode] = useState<Formule>("mensuel");
  const annuel = periode === "annuel";
  // Prix ramené au mois pour l'annuel, arrondi au centime inférieur.
  const parMois = annuel ? Math.floor((ABONNEMENT.annuel.chf / 12) * 100) / 100 : ABONNEMENT.mensuel.chf;
  const parMoisMax = annuel ? Math.floor((PRO_MAX.annuel.chf / 12) * 100) / 100 : PRO_MAX.mensuel.chf;
  // Le niveau choisi ici est repris, coché, à l'étape du paiement.
  const retenir = (n: "pro" | "pro_max") => retenirNiveau(n);

  const cartes: { id: Niveau; nom: string; accroche: string; prix: React.ReactNode; detail: string; points: CleMessage[]; avant?: string; action: React.ReactNode; vedette?: boolean; bientot?: boolean }[] = [
    {
      id: "gratuit", nom: t("formules.gratuitNom"), accroche: t("formules.gratuitAccroche"),
      prix: <>0 <span className="fo-devise">CHF</span></>, detail: t("formules.gratuitDetail"),
      points: ["formules.lFiche", "formules.lOffres", "formules.lExplorer", "formules.lPartage", "formules.lLangues"],
      action: <a href="#trouver-prix-cadre" className="btn btn-clair btn-bloc">{t("formules.gratuitAction")}</a>,
    },
    {
      id: "pro", nom: t("formules.proNom"), accroche: t("formules.proAccroche"), vedette: true,
      // Annuel : le prix de l'année en grand, pour que la différence se voie.
      prix: <>{prixChf(annuel ? ABONNEMENT.annuel.chf : ABONNEMENT.mensuel.chf)} <span className="fo-devise">CHF</span>{annuel && <span className="fo-offert">{t("formules.moisOffert")}</span>}</>,
      detail: annuel ? t("formules.proDetailAn", { mois: prixChf(parMois) }) : t("formules.proDetailMois"),
      avant: t("formules.toutGratuit"),
      points: ["formules.lCompte", "formules.lPerso", "formules.lPhotos", ...(publicationOffres ? ["formules.lPublier" as CleMessage] : []), "formules.lStats", "formules.lTableau", "formules.lBadge"],
      action: <a href="#trouver-prix-cadre" onClick={() => retenir("pro")} className="btn btn-marque btn-bloc">{t("formules.proAction")} <ArrowRight size={16} aria-hidden="true" /></a>,
    },
    {
      id: "max", nom: t("formules.maxNom"), accroche: t("formules.maxAccroche"), bientot: !candidaturesOuvertes,
      prix: <>{prixChf(annuel ? PRO_MAX.annuel.chf : PRO_MAX.mensuel.chf)} <span className="fo-devise">CHF</span>{annuel && <span className="fo-offert">{t("formules.moisOffert")}</span>}</>,
      detail: annuel ? t("formules.proDetailAn", { mois: prixChf(parMoisMax) }) : t("formules.proDetailMois"),
      avant: t("formules.toutPro"),
      points: ["formules.lPostuler", "formules.lCv", "formules.lSuivi", "formules.lEquipe"],
      action: candidaturesOuvertes
        ? <><a href="#trouver-prix-cadre" onClick={() => retenir("pro_max")} className="btn btn-encre btn-bloc">{t("formules.maxChoisir")}</a><p className="fo-note">{t("formules.maxDejaPro")}</p></>
        : <><a href={`mailto:contact@workie.ch?subject=${encodeURIComponent("Workie Pro Max")}`} className="btn btn-encre btn-bloc">{t("formules.maxAction")}</a><p className="fo-note">{t("formules.maxDetail")}</p></>,
    },
  ];

  return (
    <div className="fo">
      <style>{`
        .fo { max-width: 1120px; margin: 0 auto; }
        .fo-bascule { display: inline-flex; padding: 4px; border-radius: 999px; background: var(--surface2); border: 1px solid var(--border); gap: 2px; }
        .fo-bascule button { border: 0; background: transparent; color: var(--text-muted); font: inherit; font-size: 14px; font-weight: 650; padding: 9px 18px; border-radius: 999px; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; min-height: 48px; }
        .fo-bascule button[aria-pressed="true"] { background: var(--surface); color: var(--text); box-shadow: 0 1px 3px rgba(0,0,0,0.12); }
        .fo-cartes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; margin-top: 34px; align-items: stretch; }
        .fo-cartes.deux { grid-template-columns: repeat(2, minmax(0, 1fr)); max-width: 780px; margin-left: auto; margin-right: auto; }
        .fo-carte { position: relative; display: flex; flex-direction: column; text-align: left; background: var(--surface); border: 1px solid var(--border); border-radius: 22px; padding: 28px 26px 26px; }
        .fo-carte.vedette { border: 2px solid var(--brand); box-shadow: 0 22px 60px rgba(110,86,207,0.18); }
        .fo-etiquette { position: absolute; top: -13px; left: 24px; font-size: 12px; font-weight: 750; letter-spacing: 0.02em; padding: 5px 12px; border-radius: 999px; }
        .fo-etiquette.vedette { background: var(--brand); color: #fff; }
        .fo-etiquette.bientot { background: var(--encre); color: var(--encre-texte); display: inline-flex; align-items: center; gap: 5px; }
        .fo-nom { font-size: 21px; font-weight: 800; letter-spacing: -0.02em; }
        .fo-accroche { font-size: 14.5px; color: var(--text-muted); line-height: 1.5; margin-top: 6px; min-height: 44px; }
        .fo-offert { display: inline-block; vertical-align: middle; margin-left: 10px; font-size: 12.5px; font-weight: 800; letter-spacing: 0; padding: 4px 10px; border-radius: 999px; color: #047857; background: rgba(16,185,129,0.14); }
        .fo-bascule-offert { font-size: 11.5px; font-weight: 800; color: #047857; background: rgba(16,185,129,0.14); padding: 2px 7px; border-radius: 999px; margin-left: 4px; }
        :root[data-theme="dark"] .fo-offert, :root[data-theme="dark"] .fo-bascule-offert { color: #6ee7b7; background: rgba(16,185,129,0.18); }
        @media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .fo-offert, :root:not([data-theme="light"]) .fo-bascule-offert { color: #6ee7b7; background: rgba(16,185,129,0.18); } }
        .fo-prix { font-size: 46px; font-weight: 800; letter-spacing: -0.04em; line-height: 1; margin-top: 22px; font-variant-numeric: tabular-nums; }
        .fo-devise { font-size: 18px; font-weight: 650; letter-spacing: 0; color: var(--text-muted); }
        .fo-sur-mesure { font-size: 30px; letter-spacing: -0.03em; }
        .fo-detail { font-size: 13.5px; color: var(--text-muted); margin-top: 8px; min-height: 20px; }
        .fo-action { margin: 22px 0 22px; }
        .fo-note { font-size: 12.5px; color: var(--text-muted); line-height: 1.5; margin: 10px 0 0; }
        .fo-avant { font-size: 13.5px; font-weight: 750; margin-bottom: 10px; }
        .fo-points { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; }
        .fo-points li { display: flex; gap: 10px; font-size: 14.5px; line-height: 1.45; }
        .fo-points svg { flex-shrink: 0; margin-top: 2px; color: var(--brand); }
        .fo-carte.bientot .fo-points svg { color: var(--text-muted); }
        .fo-comparer { margin-top: 64px; }
        .fo-comparer h3 { font-size: clamp(20px, 2.4vw, 26px); font-weight: 800; letter-spacing: -0.03em; text-align: center; margin-bottom: 24px; }
        .fo-table-cadre { overflow: clip; border: 1px solid var(--border); border-radius: 18px; background: var(--surface); }
        .fo-table { width: 100%; border-collapse: collapse; font-size: 14.5px; }
        .fo-table th, .fo-table td { padding: 13px 18px; border-bottom: 1px solid var(--border); text-align: center; }
        .fo-table th:first-child, .fo-table td:first-child { text-align: left; }
        .fo-table thead th { font-size: 15px; font-weight: 800; position: sticky; top: 56px; z-index: 2; background: var(--surface); box-shadow: 0 1px 0 var(--border); }
        .fo-table thead th.vedette { color: var(--brand); }
        .fo-table tr.fo-groupe td { font-size: 12px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; color: var(--text-muted); background: var(--surface2); padding: 10px 18px; }
        .fo-table tbody tr:last-child td { border-bottom: 0; }
        .fo-table td.oui svg { color: var(--brand); }
        .fo-table td.non svg { color: var(--border2); }
        .fo-table td.vedette { background: rgba(110,86,207,0.05); }
        @media (max-width: 900px) {
          .fo-cartes, .fo-cartes.deux { grid-template-columns: 1fr; gap: 26px; max-width: 460px; margin-left: auto; margin-right: auto; }
          .fo-accroche { min-height: 0; }
          .fo-carte.vedette { order: -1; }
        }
        /* Sur téléphone, le tableau tient dans l'écran : la fonction à gauche,
           trois colonnes étroites à droite. Pas de défilement de côté, où la
           moitié des colonnes disparaît sans qu'on le sache. */
        @media (max-width: 600px) {
          .fo-carte { padding: 26px 20px 22px; }
          .fo-table { min-width: 0; font-size: 13.5px; table-layout: fixed; }
          .fo-table th, .fo-table td { padding: 12px 4px; }
          .fo-table th:first-child, .fo-table td:first-child { padding: 12px 8px 12px 14px; }
          .fo-table col.fo-col-niveau { width: 58px; }
          .fo-table thead th { font-size: 12.5px; }
          .fo-table tr.fo-groupe td { padding: 9px 14px; font-size: 11px; }
          .fo-table svg { width: 17px; height: 17px; }
        }
      `}</style>

      <div style={{ display: "flex", justifyContent: "center" }}>
        <div className="fo-bascule" role="group" aria-label={t("formules.periode")}>
          <button type="button" aria-pressed={!annuel} onClick={() => setPeriode("mensuel")}>{t("formules.mensuel")}</button>
          <button type="button" aria-pressed={annuel} onClick={() => setPeriode("annuel")}>
            {t("formules.annuel")} <span className="fo-bascule-offert">{t("formules.moisOffert")}</span>
          </button>
        </div>
      </div>

      <div className={`fo-cartes${NIVEAUX.length === 2 ? " deux" : ""}`}>
        {cartes.filter(c => NIVEAUX.includes(c.id)).map(c => (
          <section key={c.id} className={`fo-carte${c.vedette ? " vedette" : ""}${c.bientot ? " bientot" : ""}`} aria-labelledby={`fo-${c.id}`}>
            {c.vedette && <span className="fo-etiquette vedette">{t("formules.recommande")}</span>}
            {c.bientot && <span className="fo-etiquette bientot"><Sparkles size={12} aria-hidden="true" /> {t("formules.bientot")}</span>}
            <h3 id={`fo-${c.id}`} className="fo-nom">{c.nom}</h3>
            <p className="fo-accroche">{c.accroche}</p>
            <p className="fo-prix">{c.prix}</p>
            <p className="fo-detail">{c.detail}</p>
            <div className="fo-action">{c.action}</div>
            {c.avant && <p className="fo-avant">{c.avant}</p>}
            <ul className="fo-points">
              {c.points.map(p => <li key={p}><Check size={17} strokeWidth={2.6} aria-hidden="true" />{t(p)}</li>)}
            </ul>
          </section>
        ))}
      </div>

      <div className="fo-comparer">
        <h3>{t("formules.comparer")}</h3>
        <div className="fo-table-cadre">
          <table className="fo-table">
            <colgroup><col />{NIVEAUX.map(n => <col key={n} className="fo-col-niveau" />)}</colgroup>
            <thead>
              <tr>
                <th scope="col" style={{ fontSize: 13, fontWeight: 650, color: "var(--text-muted)" }}>{t("formules.fonction")}</th>
                <th scope="col">{t("formules.gratuitNom")}</th>
                <th scope="col" className="vedette">{t("formules.proNom")}</th>
                {candidaturesOuvertes && <th scope="col">{t("formules.maxNom")}</th>}
              </tr>
            </thead>
            <tbody>
              {VISIBLES.flatMap(g => [
                <tr key={g.groupe} className="fo-groupe"><td colSpan={NIVEAUX.length + 1}>{t(g.groupe)}</td></tr>,
                ...g.lignes.map(l => (
                  <tr key={l.cle}>
                    <th scope="row" style={{ fontWeight: 500 }}>{t(l.cle)}</th>
                    {NIVEAUX.map(n => {
                      const oui = l.dans.includes(n);
                      return (
                        <td key={n} className={`${oui ? "oui" : "non"}${n === "pro" ? " vedette" : ""}`}>
                          {oui ? <Check size={18} strokeWidth={2.6} aria-label={t("formules.inclus")} /> : <Minus size={18} aria-label={t("formules.nonInclus")} />}
                        </td>
                      );
                    })}
                  </tr>
                )),
              ])}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
