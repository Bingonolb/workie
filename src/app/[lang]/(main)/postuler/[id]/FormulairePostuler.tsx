"use client";

import { useActionState, useEffect, useRef, useState, startTransition } from "react";
import { oublier, oublierPersistant, CLE_PROFIL } from "@/lib/cacheSession";
import Link from "next/link";
import { FileText, CheckCircle2, ShieldCheck, X, RotateCcw } from "lucide-react";
import { useT, useLangue } from "@/i18n/FournisseurLangue";
import { postuler, type EtatPostuler } from "@/lib/actions/candidatures";

// Mêmes limites que le serveur : 4 Mo par document, 4 Mo les deux ensemble.
const MAX = 4 * 1024 * 1024;

type Reprise = { cvNom: string; le: string; telephone: string | null } | null;

/** Un champ de fichier PDF : toucher pour choisir, ou glisser le fichier dessus. */
/** « 312 Ko », « 1,4 Mo » : comme on le lit en Suisse romande ou alémanique. */
function poids(octets: number, langue: string): string {
  const loc = langue === "de" ? "de-CH" : "fr-CH";
  return octets < 1024 * 1024
    ? `${Math.max(1, Math.round(octets / 1024))} Ko`.replace("Ko", langue === "de" ? "KB" : "Ko")
    : `${(octets / 1024 / 1024).toLocaleString(loc, { maximumFractionDigits: 1 })} ${langue === "de" ? "MB" : "Mo"}`;
}

function ChampPdf({ nom, titre, choisir, aide, requis, fichier, setFichier, erreur, setErreur, auChoix }: {
  nom: "cv" | "lettre"; titre: string; choisir: string; aide: string; requis: boolean;
  fichier: File | null; setFichier: (f: File | null) => void; erreur: string | null; setErreur: (e: string | null) => void;
  /** Un nouveau fichier efface l'erreur précédente du serveur. */
  auChoix: () => void;
}) {
  const t = useT();
  const langue = useLangue();
  const champ = useRef<HTMLInputElement>(null);
  const [survol, setSurvol] = useState(false);
  // Retiré par le formulaire (document refusé par le serveur) : le champ du
  // navigateur doit se vider aussi, sinon le même fichier repartirait.
  useEffect(() => { if (!fichier && champ.current) champ.current.value = ""; }, [fichier]);
  const vider = () => { setFichier(null); if (champ.current) champ.current.value = ""; };
  const prendre = (f: File | null) => {
    setErreur(null);
    auChoix();
    if (!f) { vider(); return; }
    // Un PDF venu de Google Drive ou de « Fichiers » n'a pas toujours
    // l'extension : son type suffit. Le serveur tranche sur le contenu.
    if (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) { setErreur(t(nom === "cv" ? "postuler.eCvFormat" : "postuler.eLettreFormat")); vider(); return; }
    if (f.size > MAX) { setErreur(t(nom === "cv" ? "postuler.eCvTaille" : "postuler.eLettreTaille")); vider(); return; }
    setFichier(f);
  };
  return (
    <div className="fp-champ">
      <span>{titre}</span>
      <label
        className={`fp-fichier${fichier ? " choisi" : ""}${survol ? " survol" : ""}`}
        onDragOver={e => { e.preventDefault(); setSurvol(true); }}
        onDragLeave={() => setSurvol(false)}
        onDrop={e => {
          e.preventDefault(); setSurvol(false);
          const f = e.dataTransfer.files?.[0] ?? null;
          // Le fichier déposé doit aussi partir avec le formulaire.
          if (f && champ.current) { const dt = new DataTransfer(); dt.items.add(f); champ.current.files = dt.files; }
          prendre(f);
        }}
      >
        <FileText size={20} aria-hidden="true" />
        <span style={{ minWidth: 0, flex: 1 }}>
          <strong style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{fichier ? fichier.name : choisir}</strong>
          <small>{fichier ? `${poids(fichier.size, langue)} · ${t("postuler.cvChanger")}` : aide}</small>
        </span>
        <input ref={champ} name={nom} type="file" accept="application/pdf,.pdf" aria-required={requis} onChange={e => prendre(e.target.files?.[0] ?? null)} className="fp-cache" />
      </label>
      {fichier && !requis && (
        <button type="button" className="fp-retirer" onClick={vider}><X size={14} aria-hidden="true" /> {t("postuler.retirerFichier")}</button>
      )}
      {erreur && <p role="alert" className="fp-erreur">{erreur}</p>}
    </div>
  );
}

export function FormulairePostuler({ offre, entreprise, retour, initial, reprise, lettreObligatoire = false }: {
  offre: string; entreprise: string; retour: string; lettreObligatoire?: boolean;
  initial: { prenom: string; nom: string; email: string };
  reprise: Reprise;
}) {
  const t = useT();
  const langue = useLangue();
  const [cv, setCv] = useState<File | null>(null);
  const [lettre, setLettre] = useState<File | null>(null);
  // Une coupure réseau ou un envoi refusé avant le serveur ne doit jamais
  // remplacer la page : le candidat garderait tout ce qu'il a saisi.
  const [etat, envoyer, enCours] = useActionState<EtatPostuler, FormData>(async (avant, donnees) => {
    try {
      const r = await postuler(avant, donnees);
      // La carte « Mes candidatures » du profil apparaît dès la première :
      // le profil gardé en mémoire ne la connaît pas encore.
      if (r.ok) { oublier(CLE_PROFIL); oublierPersistant(CLE_PROFIL); }
      // Un document refusé ne reste pas affiché comme s'il était accepté.
      if (r.champ === "cv") setCv(null);
      if (r.champ === "lettre") setLettre(null);
      return r;
    } catch { return { error: t("postuler.eReseau") }; }
  }, {});
  const [manque, setManque] = useState<string | null>(null);
  const [erreurCv, setErreurCv] = useState<string | null>(null);
  const [erreurLettre, setErreurLettre] = useState<string | null>(null);
  const [reprendre, setReprendre] = useState(!!reprise);
  const [longueur, setLongueur] = useState(0);
  // L'erreur du serveur reste jusqu'au prochain choix de fichier : on ne garde
  // jamais à l'écran un refus qui ne concerne plus le fichier choisi.
  const [erreurVue, setErreurVue] = useState<EtatPostuler | null>(null);
  const blocErreur = useRef<HTMLParagraphElement>(null);
  const erreurServeur = etat.error && erreurVue !== etat ? etat.error : null;
  useEffect(() => { if (erreurServeur) blocErreur.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [erreurServeur]);
  const masquer = () => { setErreurVue(etat); setManque(null); };

  if (etat.ok) {
    return (
      <div className="carte-postuler" role="status">
        <CheckCircle2 size={28} color="#10b981" aria-hidden="true" />
        <h2 style={{ fontSize: 20, fontWeight: 800, margin: "10px 0 6px" }}>{t("postuler.okTitre")}</h2>
        <p style={{ color: "var(--text-muted)", margin: "0 0 18px", lineHeight: 1.6 }}>{t("postuler.okTexte", { entreprise })}</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/mes-candidatures" className="btn btn-encre">{t("postuler.okVoir")}</Link>
          <Link href={retour} className="btn btn-clair">{t("postuler.okRetour")}</Link>
        </div>
      </div>
    );
  }

  const date = (d: string) => new Date(d).toLocaleDateString(langue === "de" ? "de-CH" : "fr-CH", { day: "numeric", month: "long", timeZone: "Europe/Zurich" });
  const pret = reprendre || !!cv;

  return (
    // Envoi sans la remise à zéro automatique du formulaire : après une erreur,
    // le candidat retrouve son message et ses fichiers.
    // Un fichier lâché à côté de la zone ne doit pas remplacer la page (et
    // effacer ce qui a été saisi) : le navigateur l'ouvrirait sinon.
    <form className="carte-postuler form-postuler" onDragOver={e => e.preventDefault()} onDrop={e => e.preventDefault()} onSubmit={e => {
      e.preventDefault();
      setManque(null);
      if (!pret) { setManque(t("postuler.cvManquant")); return; }
      if (lettreObligatoire && !lettre) { setManque(t("postuler.lettreManquante", { entreprise })); return; }
      if ((reprendre ? 0 : cv?.size ?? 0) + (lettre?.size ?? 0) > MAX) { setManque(t("postuler.eTailleTotale")); return; }
      const donnees = new FormData(e.currentTarget);
      if (reprendre) { donnees.delete("cv"); donnees.set("reprendre", "1"); }
      startTransition(() => envoyer(donnees));
    }}>
      <input type="hidden" name="offre" value={offre} />
      <div className="fp-deux">
        <label className="fp-champ"><span>{t("postuler.prenom")}</span>
          <input name="prenom" required maxLength={80} defaultValue={initial.prenom} autoComplete="given-name" />
        </label>
        <label className="fp-champ"><span>{t("postuler.nom")}</span>
          <input name="nom" required maxLength={80} defaultValue={initial.nom} autoComplete="family-name" />
        </label>
      </div>
      <div className="fp-deux">
        <label className="fp-champ"><span>{t("postuler.email", { entreprise })}</span>
          <input name="email" type="email" required maxLength={254} defaultValue={initial.email} autoComplete="email" />
          <small className="fp-aide">{t("postuler.emailAide")}</small>
        </label>
        <label className="fp-champ"><span>{t("postuler.telephone")}</span>
          <input name="telephone" type="tel" maxLength={40} autoComplete="tel" defaultValue={reprise?.telephone ?? ""} />
        </label>
      </div>

      {reprise && reprendre ? (
        <div className="fp-champ">
          <span>{t("postuler.cv")}</span>
          <div className="fp-fichier choisi" style={{ cursor: "default" }}>
            <RotateCcw size={20} aria-hidden="true" />
            <span style={{ minWidth: 0, flex: 1 }}>
              <strong style={{ display: "block" }}>{t("postuler.reprendre")}</strong>
              <small style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t("postuler.reprendreDetail", { nom: reprise.cvNom, date: date(reprise.le) })}</small>
            </span>
          </div>
          <button type="button" className="fp-retirer" onClick={() => setReprendre(false)}>{t("postuler.nouveauCv")}</button>
        </div>
      ) : (
        <>
          <ChampPdf nom="cv" titre={t("postuler.cv")} choisir={t("postuler.cvChoisir")} aide={t("postuler.cvAide")} requis
            fichier={cv} setFichier={setCv} erreur={erreurCv} setErreur={setErreurCv} auChoix={masquer} />
          {reprise && <button type="button" className="fp-retirer" style={{ marginTop: -8 }} onClick={() => { setReprendre(true); setCv(null); setErreurCv(null); masquer(); }}><RotateCcw size={14} aria-hidden="true" /> {t("postuler.reprendre")}</button>}
        </>
      )}

      <ChampPdf nom="lettre" titre={t(lettreObligatoire ? "postuler.lettreRequise" : "postuler.lettre")} choisir={t("postuler.lettreChoisir")} aide={t("postuler.lettreAide")} requis={lettreObligatoire}
        fichier={lettre} setFichier={setLettre} erreur={erreurLettre} setErreur={setErreurLettre} auChoix={masquer} />

      <label className="fp-champ">
        <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
          {t("postuler.message", { entreprise })}
          <small style={{ fontWeight: 400, color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>{longueur > 1600 ? t("postuler.messageCompteur", { n: longueur }) : ""}</small>
        </span>
        <textarea name="message" rows={5} maxLength={2000} placeholder={t("postuler.messageAide")} onChange={e => setLongueur(e.target.value.length)} />
      </label>

      <label className="fp-accord">
        <input type="checkbox" name="accord" required />
        <span>{t("postuler.accord", { entreprise })} <Link href="/confidentialite" target="_blank">{t("postuler.confidentialite")}</Link></span>
      </label>

      {(manque || erreurServeur) && <p ref={blocErreur} role="alert" className="fp-erreur fp-erreur-bloc">{manque ?? erreurServeur}</p>}
      {/* Un seul bouton violet par parcours : « Postuler sur Workie », sur l'offre. */}
      <button type="submit" className="btn btn-encre btn-lg btn-bloc" disabled={enCours}>
        {enCours ? t("postuler.envoi") : t("postuler.envoyer")}
      </button>
      <p className="fp-securite"><ShieldCheck size={15} aria-hidden="true" /> {t("postuler.securite", { entreprise })}</p>

      <style>{`
        .form-postuler { display: grid; gap: 16px; }
        .fp-deux { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .fp-champ { display: grid; gap: 6px; font-size: 13px; font-weight: 600; color: var(--text); }
        .fp-champ input:not([type=file]), .fp-champ textarea { font: inherit; font-weight: 400; font-size: 15px; padding: 11px 13px; border-radius: 11px; border: 1px solid var(--border); background: var(--surface2); color: var(--text); width: 100%; box-sizing: border-box; }
        .fp-champ textarea { resize: vertical; line-height: 1.55; }
        .fp-aide { font-size: 12px; font-weight: 400; color: var(--text-muted); line-height: 1.45; }
        .fp-erreur-bloc { padding: 10px 12px; border-radius: 10px; background: rgba(239,68,68,.08); }
        .fp-fichier { position: relative; display: flex; align-items: center; gap: 12px; padding: 14px; min-height: 48px; border-radius: 12px; border: 1.5px dashed var(--border2); background: var(--surface2); cursor: pointer; font-weight: 400; transition: border-color .15s, background .15s; }
        .fp-fichier.choisi { border-style: solid; border-color: var(--brand); }
        .fp-fichier.survol { border-color: var(--brand); background: color-mix(in srgb, var(--brand) 8%, var(--surface2)); }
        .fp-fichier small { display: block; color: var(--text-muted); font-size: 12.5px; margin-top: 2px; }
        .fp-fichier:focus-within { outline: 2px solid var(--brand); outline-offset: 2px; }
        .fp-cache { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
        .fp-retirer { justify-self: start; display: inline-flex; align-items: center; gap: 5px; min-height: 48px; background: none; border: none; padding: 0; color: var(--text-muted); font: inherit; font-size: 13px; font-weight: 500; text-decoration: underline; cursor: pointer; }
        .fp-retirer:hover { color: var(--text); }
        .fp-accord { display: flex; gap: 10px; align-items: flex-start; font-size: 13px; line-height: 1.55; color: var(--text-muted); }
        .fp-accord input { margin-top: 3px; width: 18px; height: 18px; flex-shrink: 0; accent-color: var(--brand); }
        .fp-accord a { color: var(--brand); }
        .fp-erreur { color: #ef4444; font-size: 13.5px; margin: 0; }
        .fp-securite { display: flex; gap: 7px; align-items: flex-start; justify-content: center; text-align: center; font-size: 12.5px; color: var(--text-muted); margin: -4px 0 0; line-height: 1.5; }
        .fp-securite svg { flex-shrink: 0; margin-top: 1px; }
        @media (max-width: 560px) { .fp-deux { grid-template-columns: 1fr; } }
      `}</style>
    </form>
  );
}
