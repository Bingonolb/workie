import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { RailVitrine } from "@/components/RailVitrine";
import { LandingFaq } from "@/components/LandingFaq";
import { PiedAccueil } from "@/components/PiedAccueil";
import { StylesLanding, NavLanding } from "@/components/StylesLanding";
import { largeurCouverture } from "@/lib/coverUrl";
import { urlFiche } from "@/lib/urlFiche";
import { revendicationOuverte, creationOuverte, publiciteOuverte } from "@/lib/ouverture";
import type { Company } from "@/lib/types";
import { tServeur, langueDeLaPage } from "@/i18n/page";
import { nomVille } from "@/i18n/lieux";
import { nomSecteur } from "@/i18n/secteurs";
import { LOCALE_INTL } from "@/i18n/config";

/**
 * Accueil épuré (essai, derrière NEXT_PUBLIC_ACCUEIL_COMPACT).
 *
 * Une idée par écran, beaucoup d'air, et le produit montré plutôt que décrit :
 *   1. un titre, une phrase, un bouton, et la pile qu'on fait glisser ;
 *   2. une vitrine d'entreprises en grandes photos, qui défile à l'horizontale ;
 *   3. trois phrases, rien d'autre ;
 *   4. les secteurs, en un geste ;
 *   5. la FAQ, puis les entreprises, discrètement, au-dessus du pied de page.
 */
export async function AccueilCompact({ entreprises, secteurs, chiffres }: {
  entreprises: Company[]; total: number; secteurs: string[];
  chiffres: { offres: number; entreprises: number; cantons: number };
}) {
  const vitrine = entreprises.filter(c => c.cover_url).slice(0, 20);
  const t = await tServeur();
  const langue = await langueDeLaPage();
  const nombre = (v: number) => v.toLocaleString(LOCALE_INTL[langue]);
  const chiffresLigne = [
    { v: chiffres.offres, l: t("accueil.chiffreOffres"), suite: t("accueil.chiffreOffresSuite") },
    { v: chiffres.entreprises, l: t("accueil.chiffreEntreprises") },
    { v: chiffres.cantons, l: t("accueil.chiffreCantons") },
    { v: 4, l: t("accueil.chiffreLangues") },
  ];
  return (
    <main className="landing-tons ae" style={{ minHeight: "100dvh", background: "var(--bg)", color: "var(--text)", display: "flex", flexDirection: "column" }}>
      <StylesLanding />
      <style>{`
        .ae { overflow-x: clip; }
        .ae-hero { text-align: center; padding: 128px 24px 136px; }
        .ae-titre { font-size: clamp(40px, 6.4vw, 84px); font-weight: 800; letter-spacing: -0.045em; line-height: 1.02;
          max-width: 980px; margin: 0 auto; text-wrap: balance; }
        .ae-titre em { font-style: normal; color: var(--brand); }
        .ae-sous { font-size: clamp(17px, 1.7vw, 21px); color: var(--text-sub); line-height: 1.5; max-width: 600px; margin: 28px auto 0; text-wrap: balance; }
        /* Deux boutons de même largeur, centrés comme un seul bloc. */
        .ae-actions { display: grid; grid-template-columns: repeat(2, 240px); gap: 12px; justify-content: center; margin: 48px auto 0; }
        .ae-bouton { width: 100%; justify-content: center; margin: 0; }
        .ae-lien { font-size: 16px; font-weight: 600; color: var(--brand); text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
        .ae-lien:hover { text-decoration: underline; text-underline-offset: 4px; }

        /* Chaque idée a son bandeau, avec ses marges en haut et en bas : un fond
           teinté, un fond sombre, un fond clair. C'est l'alternance qui délimite,
           pas des traits. */
        .ae-bloc { padding: 96px 0; }
        .ae-bande-douce { background: var(--surface2); border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
        /* Le même noir que le bandeau du profil et l'en-tête des e-mails. */
        .ae-bande-sombre { background: #101319; color: #fff; }
        .ae-bande-sombre .ae-trois h3 { color: #fff; }
        .ae-bande-sombre .ae-trois p { color: rgba(255,255,255,0.68); }
        .ae-bande-sombre .ae-eyebrow { color: rgba(255,255,255,0.55); }
        :root[data-theme="dark"] .ae-bande-sombre { background: #05060a; border-top: 1px solid rgba(255,255,255,0.06); border-bottom: 1px solid rgba(255,255,255,0.06); }
        @media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .ae-bande-sombre { background: #05060a; border-top: 1px solid rgba(255,255,255,0.06); border-bottom: 1px solid rgba(255,255,255,0.06); } }
        .ae-manifeste { text-align: center; padding: 120px 24px; }
        .ae-points { list-style: none; margin: 0 auto; padding: 0; max-width: 1040px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 56px; text-align: left; }
        .ae-points svg { width: 30px; height: 30px; fill: none; stroke: #fff; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; opacity: .9; }
        .ae-points h3 { font-size: clamp(22px, 2.2vw, 28px); font-weight: 800; letter-spacing: -0.03em; line-height: 1.12; color: #fff; margin: 22px 0 10px; }
        .ae-points p { font-size: 15px; line-height: 1.5; color: rgba(255,255,255,0.58); margin: 0; }
        .ae-eyebrow { font-size: 12.5px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--text-muted); max-width: 1180px; margin: 0 auto 26px; padding: 0 24px; }
        .ae-tete { max-width: 1180px; margin: 0 auto; padding: 0 24px; display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
        /* Les titres de section restent nettement sous le titre d'accueil :
           une seule voix forte par page, les autres l'accompagnent. */
        .ae-h2 { font-size: clamp(26px, 2.9vw, 40px); font-weight: 700; letter-spacing: -0.03em; line-height: 1.1; max-width: 640px; text-wrap: balance; }
        /* La marge latérale aligne la première carte sur le titre ; scroll-padding
           la fait respecter par l'aimantation, qui sinon colle la carte au bord. */
        .ae-rail { --marge: max(24px, calc((100vw - 1180px) / 2 + 24px));
          display: flex; gap: 18px; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none;
          padding: 34px var(--marge) 8px; scroll-padding-inline: var(--marge); -webkit-overflow-scrolling: touch; overscroll-behavior-x: contain; }
        .ae-rail::-webkit-scrollbar { display: none; }
        .ae-carte { position: relative; flex: 0 0 auto; width: clamp(240px, 26vw, 330px); aspect-ratio: 3 / 4; border-radius: 22px; overflow: hidden;
          scroll-snap-align: start; background: var(--surface2); text-decoration: none; color: #fff; isolation: isolate; }
        .ae-carte img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: transform .6s cubic-bezier(.2,.7,.2,1); z-index: -2; }
        .ae-carte::after { content: ""; position: absolute; inset: 0; z-index: -1; background: linear-gradient(to top, rgba(0,0,0,.72) 0%, rgba(0,0,0,.15) 45%, rgba(0,0,0,0) 70%); }
        .ae-carte:hover img { transform: scale(1.04); }
        .ae-carte-txt { position: absolute; left: 20px; right: 20px; bottom: 20px; }
        .ae-carte-sect { font-size: 12px; font-weight: 600; letter-spacing: .02em; opacity: .8; }
        .ae-carte-nom { font-size: 22px; font-weight: 750; letter-spacing: -0.02em; line-height: 1.15; margin-top: 4px; }
        .ae-carte-lieu { font-size: 13px; opacity: .75; margin-top: 4px; }

        .ae-trois { max-width: 1180px; margin: 0 auto; padding: 0 24px; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 40px; }
        .ae-trois h3 { font-size: clamp(19px, 1.8vw, 23px); font-weight: 700; letter-spacing: -0.02em; line-height: 1.2; }
        .ae-trois p { font-size: 16px; color: var(--text-muted); line-height: 1.55; margin-top: 12px; }

        .ae-secteurs { max-width: 1180px; margin: 30px auto 0; padding: 0 24px; display: flex; flex-wrap: wrap; gap: 10px; }
        .ae-secteurs a { display: inline-flex; align-items: center; height: 44px; padding: 0 18px; border-radius: 999px; font-size: 15px; font-weight: 550;
          color: var(--text); text-decoration: none; background: var(--surface); border: 1px solid var(--border); transition: border-color .15s, transform .15s; }
        .ae-secteurs a:hover { border-color: var(--text); transform: translateY(-1px); }

        .ae-pro { border-top: 1px solid var(--border); background: var(--surface2); }
        .ae-pro-in { max-width: 1180px; margin: 0 auto; padding: 36px 24px; display: flex; align-items: center; justify-content: space-between; gap: 14px 32px; flex-wrap: wrap; }

        /* Quatre colonnes sur ordinateur, deux sur tablette, une sur téléphone. */
        @media (max-width: 1000px) and (min-width: 761px) { .ae-trois { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @media (max-width: 760px) {
          .ae-hero { padding: 72px 20px 80px; }
          .ae-actions { grid-template-columns: minmax(0, 340px); }
          .ae-bloc { padding: 64px 0; }
          .ae-manifeste { text-align: center; padding: 120px 24px; }
        .ae-points { list-style: none; margin: 0 auto; padding: 0; max-width: 1040px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 56px; text-align: left; }
        .ae-points svg { width: 30px; height: 30px; fill: none; stroke: #fff; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; opacity: .9; }
        .ae-points h3 { font-size: clamp(22px, 2.2vw, 28px); font-weight: 800; letter-spacing: -0.03em; line-height: 1.12; color: #fff; margin: 22px 0 10px; }
        .ae-points p { font-size: 15px; line-height: 1.5; color: rgba(255,255,255,0.58); margin: 0; }
        .ae-eyebrow { padding: 0 20px; margin-bottom: 20px; }
          .ae-tete { padding: 0 20px; }
          .ae-h2 { font-size: 26px; }
          .ae-rail { --marge: 20px; padding: 24px 20px 8px; gap: 12px; }
          .ae-carte { width: 72vw; border-radius: 18px; }
          .ae-trois { grid-template-columns: 1fr; gap: 36px; padding: 0 20px; }
          /* Trois rangées qui défilent à l'horizontale : les 23 secteurs empilés
             occupaient une page et demie sur un petit téléphone. */
          .ae-secteurs { display: grid; grid-auto-flow: column; grid-template-rows: repeat(3, auto); grid-auto-columns: max-content;
            gap: 8px; overflow-x: auto; scrollbar-width: none; padding: 0 20px 4px; margin-top: 24px; overscroll-behavior-x: contain; }
          .ae-secteurs::-webkit-scrollbar { display: none; }
          .ae-secteurs a { height: 42px; font-size: 14.5px; }

          .ae-pro-in { padding: 28px 20px; }
          .ae-manifeste { padding: 80px 20px; }
          .ae-points { grid-template-columns: 1fr; gap: 44px; max-width: 340px; }
        }
        /* Les chiffres du site, en grand : calculés à chaque mise à jour. */
        /* Une seule rangée, centrée sous le titre, filets fins entre les
           chiffres. Sur téléphone, la même rangée en plus petit : quatre
           colonnes tiennent, et la page garde la même voix sur les deux. */
        .ae-chiffres-cadre { max-width: 1120px; margin: -24px auto 0; padding: 0 24px 120px; }
        .ae-chiffres { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); text-align: center; }
        .ae-chiffres > div { padding: 0 28px; border-left: 1px solid var(--border); }
        .ae-chiffres > div:first-child { border-left: none; }
        .ae-chiffre { font-size: clamp(40px, 4.6vw, 64px); font-weight: 800; letter-spacing: -0.045em; line-height: 1; font-variant-numeric: tabular-nums; }
        .ae-chiffre-lib { font-size: 15px; color: var(--text-muted); margin-top: 10px; line-height: 1.4; }
        .ae-chiffres-bas { display: none; }
        @media (max-width: 760px) {
          .ae-chiffres-haut { display: none; }
          /* Après la vitrine, au calme : deux par deux, sans filet. */
          .ae-chiffres-bas { display: block; margin: 0; padding: 64px 20px; }
          .ae-chiffres-bas .ae-chiffres { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 40px 12px; }
          .ae-chiffres-bas .ae-chiffres > div { border-left: none; padding: 0; }
          .ae-chiffres-bas .ae-chiffre { font-size: 44px; }
          .ae-chiffres-bas .ae-chiffre-lib { font-size: 14px; margin-top: 8px; }
        }
        @media (prefers-reduced-motion: reduce) { .ae-carte img, .ae-secteurs a { transition: none; } }
      `}</style>
      <NavLanding />

      {/* 1 ── Le titre, et le produit */}
      <section className="ae-hero">
        <h1 className="ae-titre">{t("accueil.titre")} <em>{t("accueil.titreAccent")}</em></h1>
        <p className="ae-sous">{t("accueil.sousTitre")}</p>
        {/* Deux portes d'entrée, côte à côte et de même poids visuel : la
            grille ou le swipe. La pile de démonstration a été retirée, elle
            redisait ce que le second bouton propose. */}
        <div className="ae-actions">
          <Link href="/explore" className="btn btn-marque btn-lg ae-bouton">{t("accueil.decouvrir")}</Link>
          <Link href="/explore?view=swipe" className="btn btn-clair btn-lg ae-bouton">{t("accueil.essayerSwipe")}</Link>
        </div>
      </section>

      <section className="ae-chiffres-cadre ae-chiffres-haut" aria-label={t("accueil.enChiffres")}>
        <div className="ae-chiffres">
          {chiffresLigne.map(({ v, l, suite }: { v: number; l: string; suite?: string }) => (
            <div key={l}>
              <p className="ae-chiffre">{nombre(v)}</p>
              <p className="ae-chiffre-lib">{l}{suite && <span className="ae-chiffre-suite">{suite}</span>}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 2 ── La vitrine */}
      {vitrine.length > 0 && (
        <section className="ae-bloc ae-bande-douce" aria-labelledby="ae-vitrine">
          <div className="ae-tete">
            <h2 id="ae-vitrine" className="ae-h2">{t("accueil.employeurs")}</h2>
            <Link href="/explore" className="ae-lien">{t("accueil.toutVoir")} <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
          <RailVitrine>
            {vitrine.map((c, i) => (
              <Link key={c.id} href={urlFiche(c)} className="ae-carte" aria-label={`${c.name}, ${nomVille(c.city, langue)}`}>
                {/* Les photos sont en paysage (16:9), la carte en portrait (3:4) :
                    pour la remplir sans flou, l'image doit être environ 2,4 fois
                    plus large que la carte. D'où « sizes » bien au-delà de la
                    largeur affichée. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={largeurCouverture(c.cover_url!, 940)}
                  srcSet={[640, 940, 1280, 1920].map(w => `${largeurCouverture(c.cover_url!, w)} ${w}w`).join(", ")}
                  sizes="(max-width: 760px) 171vw, 790px" alt="" loading={i < 3 ? "eager" : "lazy"} decoding="async" fetchPriority={i === 0 ? "high" : "auto"} />
                <span className="ae-carte-txt">
                  <span className="ae-carte-sect" style={{ display: "block" }}>{c.subsector || nomSecteur(c.sector, langue)}</span>
                  <span className="ae-carte-nom" style={{ display: "block" }}>{c.name}</span>
                  <span className="ae-carte-lieu" style={{ display: "block" }}>{nomVille(c.city, langue)}</span>
                </span>
              </Link>
            ))}
          </RailVitrine>
        </section>
      )}

      {/* Sur téléphone, les chiffres viennent après la vitrine : sous le titre,
          ils chargeaient le premier écran. */}
      <section className="ae-chiffres-cadre ae-chiffres-bas" aria-hidden="true">
        <div className="ae-chiffres">
          {chiffresLigne.map(({ v, l, suite }: { v: number; l: string; suite?: string }) => (
            <div key={l}>
              <p className="ae-chiffre">{nombre(v)}</p>
              <p className="ae-chiffre-lib">{l}{suite && <span className="ae-chiffre-suite">{suite}</span>}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 3 ── Une phrase, trois chiffres. Rien à lire, tout à voir. */}
      <section className="ae-bloc ae-bande-sombre ae-manifeste" aria-label={t("accueil.enBref")}>
        <ul className="ae-points">
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16M14 9h5a1 1 0 0 1 1 1v11M3 21h18M8 8h2M8 12h2M8 16h2"/></svg>
            <h3>{t("accueil.point1a")}<br />{t("accueil.point1b")}</h3>
            <p>{t("accueil.point1")}</p>
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
            <h3>{t("accueil.point2a")}<br />{t("accueil.point2b")}</h3>
            <p>{t("accueil.point2")}</p>
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z"/><path d="M9 12l2 2 4-4"/></svg>
            <h3>{t("accueil.point3a")}<br />{t("accueil.point3b")}</h3>
            <p>{t("accueil.point3")}</p>
          </li>
        </ul>
      </section>

      {/* 4 ── Les secteurs */}
      <section className="ae-bloc" aria-labelledby="ae-secteurs">
        <div className="ae-tete"><h2 id="ae-secteurs" className="ae-h2">{t("accueil.metier")}</h2></div>
        <nav className="ae-secteurs" aria-label={t("accueil.secteurs")}>
          {secteurs.map(s => <Link key={s} href={`/explore?sector=${encodeURIComponent(s)}`}>{nomSecteur(s, langue)}</Link>)}
        </nav>
      </section>

      <LandingFaq />

      {/* 5 ── Les entreprises, discrètement */}
      {(revendicationOuverte || publiciteOuverte) && <section className="ae-pro" aria-label={t("accueil.pourEntreprises")}>
        <div className="ae-pro-in">
          <p style={{ fontSize: 15, color: "var(--text-muted)" }}>
            <strong style={{ color: "var(--text)", fontWeight: 650 }}>{t("accueil.recrutez")}</strong> {t("accueil.recrutezTexte")}
          </p>
          <div style={{ display: "flex", gap: 22, flexWrap: "wrap" }}>
            {revendicationOuverte && <Link href="/pour-les-entreprises" className="ae-lien">{t("accueil.gererFiche")} <ArrowRight size={15} aria-hidden="true" /></Link>}
            {creationOuverte && <Link href="/creer-entreprise" className="ae-lien">{t("accueil.ajouterEntreprise")} <ArrowRight size={15} aria-hidden="true" /></Link>}
            {publiciteOuverte && <Link href="/annonceurs" className="ae-lien">{t("accueil.publicite")} <ArrowRight size={15} aria-hidden="true" /></Link>}
          </div>
        </div>
      </section>}

      <PiedAccueil />
    </main>
  );
}