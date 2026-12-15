"use client";

import { useActionState, useRef, useState, startTransition } from "react";
import Link from "next/link";
import { FileText, CheckCircle2 } from "lucide-react";
import { useT } from "@/i18n/FournisseurLangue";
import { postuler, type EtatPostuler } from "@/lib/actions/candidatures";

const MAX = 5 * 1024 * 1024;

export function FormulairePostuler({ offre, entreprise, retour, initial }: {
  offre: string; entreprise: string; retour: string;
  initial: { prenom: string; nom: string; email: string };
}) {
  const t = useT();
  const [etat, envoyer, enCours] = useActionState<EtatPostuler, FormData>(postuler, {});
  const [fichier, setFichier] = useState<File | null>(null);
  const [erreurFichier, setErreurFichier] = useState<string | null>(null);
  const champFichier = useRef<HTMLInputElement>(null);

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

  const choisir = (f: File | null) => {
    setErreurFichier(null);
    if (!f) { setFichier(null); return; }
    if (f.type && f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) { setErreurFichier(t("postuler.eCvFormat")); setFichier(null); if (champFichier.current) champFichier.current.value = ""; return; }
    if (f.size > MAX) { setErreurFichier(t("postuler.eCvTaille")); setFichier(null); if (champFichier.current) champFichier.current.value = ""; return; }
    setFichier(f);
  };

  return (
    // Envoi sans la remise à zéro automatique du formulaire : après une erreur,
    // le candidat retrouve son message et son fichier.
    <form className="carte-postuler form-postuler" onSubmit={e => {
      e.preventDefault();
      const donnees = new FormData(e.currentTarget);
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
        <label className="fp-champ"><span>{t("postuler.email")}</span>
          <input name="email" type="email" required maxLength={254} defaultValue={initial.email} autoComplete="email" />
        </label>
        <label className="fp-champ"><span>{t("postuler.telephone")}</span>
          <input name="telephone" type="tel" maxLength={40} autoComplete="tel" />
        </label>
      </div>

      <div className="fp-champ">
        <span>{t("postuler.cv")}</span>
        <label className={fichier ? "fp-fichier choisi" : "fp-fichier"}>
          <FileText size={20} aria-hidden="true" />
          <span style={{ minWidth: 0, flex: 1 }}>
            <strong style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{fichier ? fichier.name : t("postuler.cvChoisir")}</strong>
            <small>{fichier ? `${(fichier.size / 1024 / 1024).toFixed(1)} Mo · ${t("postuler.cvChanger")}` : t("postuler.cvAide")}</small>
          </span>
          <input ref={champFichier} name="cv" type="file" accept="application/pdf,.pdf" required onChange={e => choisir(e.target.files?.[0] ?? null)} className="fp-cache" />
        </label>
        {erreurFichier && <p role="alert" className="fp-erreur">{erreurFichier}</p>}
      </div>

      <label className="fp-champ"><span>{t("postuler.message", { entreprise })}</span>
        <textarea name="message" rows={5} maxLength={2000} placeholder={t("postuler.messageAide")} />
      </label>

      <label className="fp-accord">
        <input type="checkbox" name="accord" required />
        <span>{t("postuler.accord", { entreprise })} <Link href="/confidentialite" target="_blank">{t("postuler.confidentialite")}</Link></span>
      </label>

      {etat.error && <p role="alert" className="fp-erreur">{etat.error}</p>}
      <button type="submit" className="btn btn-marque btn-lg btn-bloc" disabled={enCours || !fichier}>
        {enCours ? t("postuler.envoi") : t("postuler.envoyer")}
      </button>

      <style>{`
        .form-postuler { display: grid; gap: 16px; }
        .fp-deux { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .fp-champ { display: grid; gap: 6px; font-size: 13px; font-weight: 600; color: var(--text); }
        .fp-champ input, .fp-champ textarea { font: inherit; font-weight: 400; font-size: 15px; padding: 11px 13px; border-radius: 11px; border: 1px solid var(--border); background: var(--surface2); color: var(--text); width: 100%; box-sizing: border-box; }
        .fp-champ textarea { resize: vertical; line-height: 1.55; }
        .fp-fichier { display: flex; align-items: center; gap: 12px; padding: 14px; border-radius: 12px; border: 1.5px dashed var(--border2); background: var(--surface2); cursor: pointer; font-weight: 400; }
        .fp-fichier.choisi { border-style: solid; border-color: var(--brand); }
        .fp-fichier small { display: block; color: var(--text-muted); font-size: 12.5px; margin-top: 2px; }
        .fp-fichier:focus-within { outline: 2px solid var(--brand); outline-offset: 2px; }
        .fp-cache { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
        .fp-accord { display: flex; gap: 10px; align-items: flex-start; font-size: 13px; line-height: 1.55; color: var(--text-muted); }
        .fp-accord input { margin-top: 3px; width: 18px; height: 18px; flex-shrink: 0; accent-color: var(--brand); }
        .fp-accord a { color: var(--brand); }
        .fp-erreur { color: #ef4444; font-size: 13.5px; margin: 0; }
        @media (max-width: 560px) { .fp-deux { grid-template-columns: 1fr; } }
      `}</style>
    </form>
  );
}
