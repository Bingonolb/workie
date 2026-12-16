import Link from "next/link";
import { BadgeCheck, BarChart3, Briefcase, Inbox, PenLine } from "lucide-react";
import { tServeur } from "@/i18n/page";
import { candidaturesOuvertes } from "@/lib/ouverture";
import { ABONNEMENT, PRO_MAX, prixChf } from "@/lib/tarifs";

/**
 * Avant le formulaire : pourquoi mettre son entreprise sur Workie, ce que ça
 * coûte, comment ça se passe. Un seul bouton pour continuer ; le formulaire a
 * sa propre adresse, pour que « retour » ramène ici.
 */
export async function IntroCreation() {
  const t = await tServeur();
  const avantages = [
    { icone: PenLine, titre: t("creationIntro.a1Titre"), texte: t("creationIntro.a1") },
    { icone: Briefcase, titre: t("creationIntro.a2Titre"), texte: t("creationIntro.a2") },
    { icone: BarChart3, titre: t("creationIntro.a3Titre"), texte: t("creationIntro.a3") },
    { icone: BadgeCheck, titre: t("creationIntro.a4Titre"), texte: t("creationIntro.a4") },
  ];
  const etapes = [
    t("creation.comment1"),
    t("creation.comment2"),
    candidaturesOuvertes
      ? t("creation.comment3Max", { pro: prixChf(ABONNEMENT.mensuel.chf), max: prixChf(PRO_MAX.mensuel.chf) })
      : t("creation.comment3", { mois: prixChf(ABONNEMENT.mensuel.chf), an: prixChf(ABONNEMENT.annuel.chf) }),
  ];
  return (
    <div className="ic">
      <h1 className="ic-titre">{t("creationIntro.titre")}</h1>
      <p className="ic-texte">{t("creationIntro.texte")}</p>

      <section className="ic-carte">
        <h2 className="ic-sous">{t("creationIntro.avantagesTitre")}</h2>
        <ul className="ic-avantages">
          {avantages.map(({ icone: Icone, titre, texte }) => (
            <li key={titre}>
              <span className="ic-icone" aria-hidden="true"><Icone size={18} /></span>
              <span><strong>{titre}</strong><span>{texte}</span></span>
            </li>
          ))}
        </ul>
        {candidaturesOuvertes && (
          <div className="ic-max">
            <span className="ic-icone" aria-hidden="true"><Inbox size={18} /></span>
            <span><strong>{t("creationIntro.maxTitre")}</strong><span>{t("creationIntro.max")}</span></span>
          </div>
        )}
        <p className="ic-prix">
          {candidaturesOuvertes
            ? t("creationIntro.prix", { pro: prixChf(ABONNEMENT.mensuel.chf), max: prixChf(PRO_MAX.mensuel.chf) })
            : t("creationIntro.prixPro", { pro: prixChf(ABONNEMENT.mensuel.chf) })}
          {" "}{t("creationIntro.rien")}
        </p>
      </section>

      <section className="ic-carte">
        <h2 className="ic-sous">{t("creationIntro.commentTitre")}</h2>
        <ol className="ic-etapes">
          {etapes.map((x, i) => <li key={i}><span aria-hidden="true">{i + 1}</span><span>{x}</span></li>)}
        </ol>
      </section>

      <div className="ic-action">
        <Link href="/creer-entreprise?formulaire=1" className="btn btn-marque btn-lg btn-bloc">{t("creationIntro.commencer")}</Link>
        <p className="ic-note">{t("creationIntro.duree")}</p>
        <p className="ic-note">
          {t("creation.dejaSurWorkie")} <Link href="/pour-les-entreprises#trouver" style={{ color: "var(--brand)", fontWeight: 700 }}>{t("creation.revendiquerPlutot")} →</Link>
        </p>
      </div>

      <style>{`
        .ic { display: grid; gap: 18px; margin-top: 6px; }
        .ic-titre { font-size: 28px; font-weight: 850; letter-spacing: -0.03em; line-height: 1.15; margin: 0; text-wrap: balance; }
        .ic-texte { font-size: 15px; color: var(--text-muted); line-height: 1.6; margin: 0; max-width: 60ch; }
        .ic-carte { display: grid; gap: 14px; padding: 20px; border-radius: 18px; border: 1px solid var(--border); background: var(--surface); }
        .ic-sous { font-size: 13px; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; color: var(--text-muted); margin: 0; }
        .ic-avantages { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
        .ic-avantages li, .ic-max { display: flex; gap: 12px; align-items: flex-start; }
        .ic-avantages strong, .ic-max strong { display: block; font-size: 15px; margin-bottom: 2px; }
        .ic-avantages li > span:last-child > span, .ic-max > span:last-child > span { display: block; font-size: 14px; color: var(--text-muted); line-height: 1.5; }
        .ic-icone { width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; flex-shrink: 0; background: color-mix(in srgb, var(--brand) 12%, transparent); color: var(--brand); }
        .ic-max { padding: 14px; border-radius: 14px; background: color-mix(in srgb, var(--brand) 6%, var(--surface)); border: 1px solid color-mix(in srgb, var(--brand) 22%, var(--border)); }
        .ic-prix { font-size: 13.5px; line-height: 1.55; margin: 0; padding-top: 12px; border-top: 1px solid var(--border); }
        .ic-etapes { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
        .ic-etapes li { display: flex; gap: 12px; align-items: flex-start; font-size: 14.5px; line-height: 1.55; }
        .ic-etapes li > span:first-child { width: 24px; height: 24px; border-radius: 50%; background: var(--encre); color: var(--encre-texte); display: grid; place-items: center; font-size: 12.5px; font-weight: 800; flex-shrink: 0; }
        .ic-action { display: grid; gap: 10px; }
        .ic-note { font-size: 13px; color: var(--text-muted); text-align: center; margin: 0; line-height: 1.5; }
      `}</style>
    </div>
  );
}
