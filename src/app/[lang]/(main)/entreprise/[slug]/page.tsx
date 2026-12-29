import { cache } from "react";
import { notFound } from "next/navigation";
import { carteFiche } from "@/lib/carteFiche";
import type { Metadata } from "next";
import { HautDePage } from "@/components/HautDePage";
import Link from "next/link";
import Image from "next/image";
import { getCachedCompany, getCachedJobOffers, getCachedSuggestions, getCachedPhotosCoulisses } from "@/lib/actions/companies";
import { EnCoulisses } from "@/components/company/EnCoulisses";
import { LienOffres } from "@/components/company/LienOffres";
import { BandeauRevendication } from "@/components/company/BandeauRevendication";
import { Suspense } from "react";
import { idDeFiche } from "@/lib/resoudreFiche";
import { urlFiche } from "@/lib/urlFiche";
import { SITE_URL } from "@/lib/siteUrl";
import { slugifier, catalogueEmploi } from "@/lib/pagesEmploi";

// La fiche et ses métadonnées lisent les mêmes offres : une seule lecture par rendu.
const offresDeLaFiche = cache(getCachedJobOffers);

/**
 * Le titre que Google affiche. Les gens tapent « rolex emploi », « zkb jobs » :
 * le titre répond avec ces mots et le nombre d'offres. Sans offre, le nom, le
 * lieu et le métier : « Omega : emploi à Bienne, Horlogerie de luxe ».
 */
function titreFiche(c: { name: string; city: string | null; sector: string; subsector?: string | null }, t: Traduire, langue: Langue, n: number): string {
  if (n > 0) return t("fiche.metaTitreOffres", { nom: c.name, n });
  const metier = c.subsector || nomSecteur(c.sector, langue);
  return !c.city || /multi/i.test(c.city)
    ? t("fiche.metaTitreSuisse", { nom: c.name, metier })
    : t("fiche.metaTitreVille", { nom: c.name, ville: nomVille(c.city, langue), metier });
}
import { MapPin, Users, ArrowLeft, TrendingUp, CheckCircle, Languages } from "lucide-react";
import { ShareButton } from "@/components/ShareButton";
import { JobOfferCard } from "@/components/JobOfferCard";
import { ListeOffres } from "@/components/company/ListeOffres";
import { ViewTracker } from "@/components/ViewTracker";
import { FournisseurEtatFiche } from "@/components/company/EtatFiche";
import { ActionsFiche } from "@/components/company/Interactions";
import { BoutonRetour } from "@/components/company/BoutonRetour";

import { SECTOR_COLORS, lieuAffiche, CANTON_NAMES } from "@/lib/types";
import { languesDeTravail, languesDesOffres, abregeLangue } from "@/lib/langues";
import { langueOffre } from "@/lib/offres";
import type { Review } from "@/lib/types";
// Les 8 catégories notées vivent dans un module partagé : la synthèse, la carte
// d'avis et les tests de colonnes s'appuient sur la même liste.
import { CompanyHeroLogo } from "@/components/LogoImg";
import { logoAffichable } from "@/lib/logo";
import { LigneSuggestion } from "@/components/company/LigneSuggestion";
import { fondDensite, styleCadrageFond, sourcesBandeau } from "@/lib/coverUrl";
import { revendicationOuverte } from "@/lib/ouverture";
import { langueDeLaPage } from "@/i18n/page";
import { localiserEntreprise, localiserEntreprises } from "@/lib/traductionsEntreprises";
import { tServeur } from "@/i18n/page";
import type { Traduire } from "@/i18n/traduire";
import { nomSecteur } from "@/i18n/secteurs";
import { nomCanton } from "@/i18n/cantons";
import { nomVille } from "@/i18n/lieux";
import type { Langue } from "@/i18n/config";
import { adresse, alternates } from "@/i18n/meta";
import { cheminLangue } from "@/i18n/chemin";

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.workie.ch";

// La fiche ne lit plus ni cookie ni searchParams : Next peut la rendre une fois
// et la servir depuis le cache, et surtout la précharger au survol d'un lien —
// ce qu'une route dynamique interdit.
export const revalidate = 300;

/**
 * Pré-génère les fiches les plus consultées.
 *
 * Un segment dynamique reste rendu à la demande tant qu'aucun paramètre n'est
 * connu à la compilation — même sans lecture de cookie. Or c'est précisément ce
 * statut qui empêche Next de précharger la page au survol d'un lien : le clic
 * attend alors un aller-retour serveur complet.
 *
 * Peu de fiches, volontairement : une mise en ligne en préparait 300 par
 * langue, ce qui occupait toute la base pendant plusieurs minutes. Le site
 * ralentissait pour ceux qui le visitaient, et la mise en ligne finissait par
 * échouer. Les autres se fabriquent à la première visite, puis restent en cache.
 */
export async function generateStaticParams({ params }: { params: { lang: string } }) {
  try {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const { data } = await createAdminClient()
      .from("companies").select("slug").order("score", { ascending: false }).limit(params.lang === "fr" ? 60 : 15);
    return ((data ?? []) as unknown as { slug: string }[]).map(c => ({ slug: c.slug }));
  } catch {
    // Base injoignable à la compilation : on laisse tout se rendre à la demande
    // plutôt que de faire échouer le build.
    return [];
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const id = await idDeFiche((await params).slug);
  const langue = await langueDeLaPage();
  const t = await tServeur();
  const company = await localiserEntreprise(await getCachedCompany(id), langue);
  if (!company) return { title: t("fiche.metaIntrouvable") };
  const offres = await offresDeLaFiche(id).catch(() => []);
  // Avec des offres : combien, lesquelles, et quoi en faire. Des intitulés
  // courts et différents, pour que l'extrait ne soit pas coupé.
  const exemples = [...new Set(offres.map(o => o.title.trim()))].filter(x => x.length <= 38).slice(0, 2).join(", ");
  const desc = offres.length > 0
    ? t(exemples ? "fiche.metaDescOffresExemples" : "fiche.metaDescOffres", { nom: company.name, n: offres.length, exemples })
    : company.description
    ? company.description.slice(0, 155) + (company.description.length > 155 ? "…" : "")
    : t("fiche.metaDescription", { nom: company.name, secteur: nomSecteur(company.sector, langue), ville: nomVille(company.city ?? "", langue) });
  // Une adresse par langue : la fiche allemande se déclarait copie de la
  // française, et Google ne la gardait donc jamais.
  const url = adresse(urlFiche(company), langue);
  // Carte d'aperçu dessinée pour le partage (WhatsApp, iMessage…) : photo,
  // marque, nom, ville, secteur et nombre d'offres, en JPEG 1200 × 630.
  const ogImage = [{ url: carteFiche(BASE_URL, company, langue), width: 1200, height: 630, alt: company.name, type: "image/jpeg" }];
  return {
    title: titreFiche(company, t, langue, offres.length),
    description: desc,
    alternates: alternates(urlFiche(company), langue),
    openGraph: {
      title: t("fiche.metaSurWorkie", { nom: company.name }),
      description: desc,
      url,
      siteName: "Workie",
      type: "website",
      locale: langue === "de" ? "de_CH" : "fr_CH",
      images: ogImage,
    },
    twitter: {
      card: "summary_large_image",
      title: t("fiche.metaSurWorkie", { nom: company.name }),
      description: desc,
      images: ogImage.map(i => i.url),
    },
  };
}

/**
 * Le site de l'entreprise, sous le titre qui dit ce qu'on va y chercher.
 *
 * Rendu à deux endroits, jamais deux fois à la fois : dans la colonne de
 * gauche sous « À propos » sur téléphone, dans la colonne de droite en
 * bureau. Un seul composant pour les deux, sinon les deux versions finissent
 * par diverger.
 *
 * Réduit au site officiel. Le bloc s'appelait « Réseaux » et listait aussi
 * LinkedIn, Twitter et Instagram : sur les 1032 entreprises, 25 ont un
 * LinkedIn et aucune n'a de Twitter ni d'Instagram, et surtout un réseau
 * social n'est pas une offre d'emploi. C'est le site officiel qu'on ouvre
 * pour postuler.
 */
/*
 * Un seul bloc « Offres d'emploi » : les offres publiées sur Workie d'abord,
 * puis le site carrière de l'entreprise. Il y avait deux blocs du même nom,
 * l'un en haut avec le lien, l'autre tout en bas avec les offres : sur
 * téléphone, les offres arrivaient après toute la page.
 */
function BlocOffresEmploi({ t, url, companyId, companyName, jobs, total, slug, revendicable, independante, className, style }: { t: Traduire; url: string | null; companyId: string; companyName: string; jobs: Parameters<typeof JobOfferCard>[0]["job"][]; total: number; slug?: string | null; revendicable?: boolean; independante?: boolean; className?: string; style?: React.CSSProperties }) {
  const href = url ? (/^https?:\/\//.test(url) ? url : `https://${url}`) : null;
  return (
    <section className={`bloc-offres ${className ?? ""}`} style={style}>
      {/* Une seule pièce : le titre ouvre toutes les offres, les lignes vont
          d'un bord à l'autre, le site de l'employeur ferme le bloc. */}
      {total > 0
        ? <ListeOffres jobs={jobs} total={total} companyName={companyName} companyId={companyId} />
        : <h2 className="bloc-offres-tete"><span className="bloc-offres-titre">{t("fiche.offresEmploi")}</span></h2>}
      {href && <LienOffres href={href} companyId={companyId} />}
      {/* Discret : on le trouve quand on le cherche, il ne détourne pas le
          candidat de ce qu'il est venu faire. */}
      {revendicable && slug && (
        <Link href={`/revendiquer/${slug}`} style={{ display: "block", padding: "0 20px 16px", fontSize: 12.5, color: "var(--text-muted)", textDecoration: "underline" }}>
          {t("fiche.representez")}
        </Link>
      )}
      {/* Personne ne doit croire que l'entreprise a écrit cette page. */}
      {independante && (
        <p style={{ margin: 0, padding: "14px 20px 16px", borderTop: "1px solid var(--border)", fontSize: 12.5, lineHeight: 1.55, color: "var(--text-muted)" }}>
          {t("fiche.independante", { nom: companyName })}{" "}
          <a href={`mailto:contact@workie.ch?subject=${encodeURIComponent(`${t("fiche.corriger")} : ${companyName}`)}`} style={{ color: "inherit", textDecoration: "underline" }}>{t("fiche.corriger")}</a>
        </p>
      )}
    </section>
  );
}

export default async function CompanyPage({ params }: { params: Promise<{ slug: string }> }) {
  const id = await idDeFiche((await params).slug);

  // Aucune lecture de cookie ni de searchParams ici : c'est ce qui permet à
  // Next de rendre la fiche une fois pour tout le monde et de la servir depuis
  // le cache. Ce qui dépend du visiteur est chargé par FournisseurEtatFiche.
  // Les avis ne sont plus lus : ils ne sont ni affichés ni résumés, et une
  // donnée qu'on ne montre pas ne doit pas être envoyée avec la page.
  // La fiche brute (français) sert aux recherches en base ; la fiche traduite, à l affichage.
  const brute = await getCachedCompany(id);
  const company = await localiserEntreprise(brute, await langueDeLaPage()).catch(() => brute);

  if (!company) notFound();
  const langue = await langueDeLaPage();
  const t = await tServeur();


  const [jobs, groupesBruts, photos, { pages: pagesEmploi }] = await Promise.all([
    offresDeLaFiche(id),
    getCachedSuggestions(company.id, company.sector, brute?.subsector ?? null, company.canton ?? null).catch(() => []),
    // Réservé aux fiches abonnées : à la fin de l'abonnement, les photos
    // restent en base mais ne s'affichent plus.
    company.is_subscribed ? getCachedPhotosCoulisses(company.id).catch(() => []) : Promise.resolve([]),
    catalogueEmploi().catch(() => ({ pages: [] })),
  ]);

  // Les suggestions dans la langue de la page : titre, sous-secteurs, villes.
  const groupesSuggestions = await Promise.all(groupesBruts.map(async g => ({
    ...g,
    titre: g.genre === "metier" ? t("fiche.aussiDans", { nom: company.subsector ?? g.valeur })
      : g.genre === "secteur" ? t("fiche.dansSecteur", { secteur: nomSecteur(g.valeur, langue) })
      // « CH » n'est pas un canton : ce sont les enseignes présentes partout.
      : g.genre === "canton" && g.valeur.toUpperCase() === "CH" ? t("fiche.danstouteLaSuisse")
      : g.genre === "canton" ? t("fiche.dansCanton", { canton: nomCanton(g.valeur, langue, CANTON_NAMES[g.valeur] ?? g.valeur) })
      : t("fiche.populaires"),
    entreprises: await localiserEntreprises(g.entreprises, langue),
  })));

  // La page n'emporte que les premières offres ; le panneau charge le reste à la demande.
  const totalOffres = jobs.length;
  const offres = jobs.slice(0, 6).map(j => ({ ...j, created_at: j.created_at ?? "" }));

  // Langues de travail, de la source la plus sûre à la moins sûre :
  //  1. celles que l'entreprise abonnée a saisies elle-même ;
  //  2. celles dans lesquelles ses offres sont réellement écrites (les
  //     langues remplies d'avance sur les fiches non gérées étaient des
  //     estimations : Planzer affichait l'anglais sans une offre en anglais) ;
  //  3. celles déjà enregistrées sur la fiche ;
  //  4. l'estimation tirée du canton.
  const saisies = (company as { langues?: string[] | null }).langues ?? [];
  const dOffres = languesDesOffres(jobs.map(j => langueOffre(j.title, j.description ?? j.missions)));
  const langues = company.is_subscribed && saisies.length > 0 ? saisies
    : dOffres.length > 0 ? dOffres
    : saisies.length > 0 ? saisies
    : languesDeTravail(company.canton ?? null, company.website_url ?? null, company.employee_range ?? null);

  const sectorColor = SECTOR_COLORS[company.sector] ?? "#8b5cf6";

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "name": company.name,
      "url": company.website_url ?? undefined,
      // Même règle que l'affichage : on ne déclare pas à Google un logo de
      // marque qu'on n'a pas le droit de diffuser.
      "logo": logoAffichable(company.logo_url) ?? undefined,
      "description": company.description ?? undefined,
      "address": { "@type": "PostalAddress", "addressLocality": company.city, "addressCountry": "CH" },
      // Pas d'aggregateRating : plus aucune note n'est affichée sur la page,
      // et Google refuse une donnée structurée qui ne correspond à rien de
      // visible.
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Workie", "item": BASE_URL },
        { "@type": "ListItem", "position": 2, "name": t("emploi.emploi"), "item": adresse("/emploi", langue) },
        { "@type": "ListItem", "position": 3, "name": nomSecteur(company.sector, langue), "item": adresse(`/emploi/${slugifier(company.sector)}`, langue) },
        { "@type": "ListItem", "position": 4, "name": company.name, "item": adresse(urlFiche(company), langue) },
      ],
    },
  ];

  return (
    <FournisseurEtatFiche companyId={company.id}>
      {revendicationOuverte && (
        <Suspense fallback={null}>
          <BandeauRevendication slug={company.slug!} dejaGeree={!!company.is_subscribed} />
        </Suspense>
      )}
    <div className="page-root">
      <HautDePage />
      <ViewTracker companyId={company.id} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/<\/script>/gi, "<\\/script>") }} />

      {/* Preload hero cover — browser fetches directly from CDN before paint */}
      {/* On préannonce la largeur réellement affichée. L'URL stockée fait
          1600 px : la précharger telle quelle faisait télécharger 198 Ko là où
          la même photo en pèse 81 à la taille du hero. */}
      {company.cover_url && (
        // Le préchargement annonce les deux densités, comme le bandeau. Il
        // n'annonçait que la version simple : un écran Retina la téléchargeait
        // pour rien, puis téléchargeait la double en affichant le bandeau.
        <link
          rel="preload"
          as="image"
          href={sourcesBandeau(company.cover_url).un}
          imageSrcSet={`${sourcesBandeau(company.cover_url).un} 1x, ${sourcesBandeau(company.cover_url).deux} 2x`}
          fetchPriority="high"
        />
      )}

      {/* Hero cover */}
      <div className="hero-cover">
        {/* CSS background = direct CDN, no Vercel proxy hop */}
        <div style={{
          position: "absolute", inset: 0,
          // La couleur dominante de la photo est peinte sous l'image : le hero
          // est coloré dès le premier rendu au lieu d'afficher un vide.
          backgroundColor: company.cover_color ?? sectorColor,
          // La photo en simple et en double densité : un écran de bureau à
          // densité double affichait jusqu'ici une image de 1280 pixels
          // agrandie trois fois.
          background: company.cover_url
            ? `${fondDensite(company.cover_url, 1920)} center / cover no-repeat, ${company.cover_color ?? sectorColor}`
            : `linear-gradient(135deg, ${sectorColor}, #f97316)`,
          // Le point choisi dans l'administration, et l'agrandissement autour.
          ...styleCadrageFond(company.cover_url),
        }} />
        {/* Top gradient — darkens so navbar stays readable */}
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, rgba(13,13,19,0.65) 0%, rgba(13,13,19,0.0) 40%, rgba(13,13,19,0.0) 50%, rgba(13,13,19,0.92) 100%)" }} />

        {/* Retour, en haut du hero et aligné sur le bord gauche du logo.
            Il vivait dans la colonne de texte, à côté du logo : il héritait
            donc de son décalage et commençait à la largeur du logo plus la
            gouttière. Le sortir et lui donner le conteneur du bas, mêmes
            marges comprises, aligne les deux bords gauches par construction
            plutôt que par une valeur recopiée. */}
        <div className="company-hero-retour">
          <div>
            <BoutonRetour style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 14.5, fontWeight: 600, color: "#fff", textDecoration: "none", background: "rgba(0,0,0,0.45)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", padding: "6px 12px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.18)" }} />
          </div>
        </div>

        <div className="company-hero-bottom" style={{ position: "absolute", bottom: 24, left: 0, right: 0 }}>
          <div className="company-hero-inner" style={{ maxWidth: 900, margin: "0 auto", padding: "0 28px", display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 16 }}>
              {/* Bloc identité — initiales par défaut, logo seulement s'il est
                  hébergé chez nous (voir logoAffichable). Toujours monté :
                  le retirer décale le titre et la ligne d'infos. */}
              <CompanyHeroLogo
                src={logoAffichable(company.logo_url)}
                alt={`${company.name} logo`}
                className="company-hero-logo"
                name={company.name}
              />
              <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <h1 className="company-hero-title" style={{ fontSize: 30, fontWeight: 900, color: "#fff", letterSpacing: "-0.03em" }}>{company.name}</h1>
                {company.is_verified && (
                  <svg viewBox="0 0 22 22" style={{ width: 22, height: 22, flexShrink: 0 }} aria-label={t("fiche.verifiee")}>
                    {/* Rayon 10,5 et non 11 : un cercle qui touche les bords de son cadre
                        y est rogné au rendu et perd sa rondeur. */}
                    <circle cx="11" cy="11" r="10.5" fill="#1D9BF0" />
                    <path d="M9.5 15.5l-4-4 1.4-1.4 2.6 2.6 5.6-5.6 1.4 1.4z" fill="#fff" />
                  </svg>
                )}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                {/* La pastille garde la couleur du secteur, mais en version
                    éclaircie pour le texte et en verre teinté pour le fond.
                    Le texte était écrit dans la couleur pure du secteur sur un
                    fond presque noir : 25 secteurs sur 39 passaient sous le
                    seuil de lisibilité, jusqu'à 2,1 pour Défense & Sécurité. */}
                <span style={{
                  padding: "3px 11px", borderRadius: 50, fontSize: 13.5, fontWeight: 650,
                  color: `color-mix(in srgb, ${sectorColor} 30%, #fff)`,
                  background: `color-mix(in srgb, ${sectorColor} 38%, rgba(10,10,14,0.55))`,
                  border: `1px solid color-mix(in srgb, ${sectorColor} 55%, transparent)`,
                  backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)",
                }}>
                  {nomSecteur(company.sector, langue)}
                </span>
                {/* Blanc à 50 % tombait à 2,6 sur une photo claire : à 85 %,
                    avec une ombre légère, il se lit sur n'importe quelle image. */}
                {company.subsector && <span style={{ fontSize: 13.5, fontWeight: 500, color: "rgba(255,255,255,0.85)", textShadow: "0 1px 3px rgba(0,0,0,0.45)" }}>{company.subsector}</span>}
              </div>
            </div>
            </div>

            {/* Actions */}
            <div className="company-hero-actions" style={{ display: "flex", gap: 8, flexShrink: 0, alignItems: "center" }}>
              {/* Le lien partagé mène au site qui tourne : depuis l'essai, vers l'essai.
                  Il menait toujours à workie.ch, où une fiche de test n'existe pas. */}
              <ShareButton name={company.name} url={`${SITE_URL}${urlFiche(company)}`} companyId={company.id} />
              <ActionsFiche companyId={company.id} companyName={company.name} slug={company.slug} gerable={revendicationOuverte && !company.is_subscribed} />
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @media (max-width: 700px) {
          .company-grid { grid-template-columns: 1fr !important; }
          .company-sidebar { position: static !important; }
          .company-stats-grid { grid-template-columns: 1fr 1fr !important; }
          .about-desktop { display: none !important; }
          .about-mobile { display: block !important; }
          .liens-desktop { display: none !important; }
          .liens-mobile { display: block !important; }
        }
        @media (min-width: 701px) {
          .about-mobile { display: none !important; }
          .liens-mobile { display: none !important; }
        }
      `}</style>
      <main className="page-main-sm">
        <div className="company-grid two-col" style={{ display: "grid", gridTemplateColumns: "1fr 340px", gap: 28, alignItems: "start" }}>
          {/* Left column */}
          <div>
            {/* Les offres d'abord, avant « À propos », sur téléphone comme sur
                ordinateur : c'est ce qu'on vient chercher, sans défiler. Sur
                téléphone les colonnes s'empilent, d'où cette copie du bloc. */}
            {(company.website_url || offres.length > 0) && (
              <BlocOffresEmploi t={t} url={company.website_url} companyId={company.id} companyName={company.name} jobs={offres} total={totalOffres} slug={company.slug} independante={!company.is_subscribed} className="liens-mobile" style={{ marginBottom: 20, display: "none" }} />
            )}

            {company.description && (
              <div className="about-mobile" style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 18, padding: "20px", marginBottom: 32, display: "none" }}>
                <h2 className="bloc-offres-titre" style={{ marginBottom: 10 }}>{t("fiche.aPropos")}</h2>
                <p style={{ fontSize: 14.5, color: "var(--text-muted)", lineHeight: 1.7 }}>{company.description}</p>
              </div>
            )}


            {/* Key stats — seules les données réellement disponibles sont
                affichées. Le salaire moyen ne provient que des avis publiés ;
                tant que personne n'en a déclaré, la tuile n'apparaît pas
                (mieux vaut rien qu'un « N/A » qui laisse croire à une donnée
                manquante alors qu'aucune n'a jamais existé). */}
            {/* auto-fit : le nombre de tuiles varie selon les données réellement
                disponibles (1 à 4), la grille s'ajuste au lieu d'être figée à 3. */}
            {/* Tuiles côte à côte, textes courts : elles tiennent sur un petit
                téléphone. Deux niveaux seulement : le libellé, discret, avec
                une icône neutre ; la valeur, en gras. Plus d'icônes de trois
                couleurs qui tiraient l'œil sans rien dire. */}
            <div className="company-stats-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12, marginBottom: 32 }}>
              {([
                { Icone: MapPin, value: lieuAffiche(company.city, company.canton, langue), label: t("fiche.lieu") },
                company.employee_range ? { Icone: Users, value: company.employee_range, label: t("fiche.employes") } : null,
                // Les langues remplacent la note : on ne postule pas dans une
                // langue qu'on ne parle pas.
                langues.length > 0 ? { Icone: Languages, value: "", codes: langues.map(l => abregeLangue(l, langue)), label: t("fiche.langues") } : null,
              ].filter(Boolean) as { Icone: typeof MapPin; value: string; codes?: string[]; label: string }[]).map(({ Icone, value, codes, label }) => (
                <div key={label} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 14, padding: "14px 16px", minWidth: 0 }}>
                  <p style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--text-muted)", lineHeight: 1.2 }}>
                    <Icone size={15} strokeWidth={2} aria-hidden="true" />{label}
                  </p>
                  {codes ? (
                    // Une pastille par langue : elles passent à la ligne entières,
                    // jamais « FR · ALL · » puis « ANG » sur un petit téléphone.
                    <p style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: 5 }}>
                      {codes.map(c => <span key={c} style={{ fontSize: 14, fontWeight: 700, lineHeight: 1, padding: "5px 7px", borderRadius: 7, background: "var(--surface2)", color: "var(--text)", letterSpacing: "0.02em" }}>{c}</span>)}
                    </p>
                  ) : (
                    <p style={{ marginTop: 8, fontSize: 17, fontWeight: 700, letterSpacing: "-0.01em", color: "var(--text)", lineHeight: 1.25, overflowWrap: "anywhere" }}>{value}</p>
                  )}
                </div>
              ))}
            </div>

            <EnCoulisses photos={photos} nom={company.name} />

            {/* Les entreprises voisines, en liste et par groupes.
                En grille, quatre vignettes se regardent en même temps et
                aucune ne se lit. En liste, on descend, un nom après l'autre.
                Et les groupes vont du plus proche au plus large, pour qu'une
                fiche isolée dans son secteur ne soit jamais un cul-de-sac. */}
            {groupesSuggestions.map(groupe => (
              <div key={groupe.titre} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 14, overflow: "hidden", marginBottom: 20 }}>
                <div style={{ padding: "22px 24px 16px" }}>
                  <h2 className="suggestion-titre">{groupe.titre}</h2>
                </div>
                {groupe.entreprises.map(c => <LigneSuggestion key={c.id} c={c} />)}
              </div>
            ))}
            {/* Vers les offres du même canton et du même secteur, chez tous les employeurs. */}
            <nav aria-label={t("emploi.elargir")} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {pagesEmploi.flatMap(p =>
                p.type === "canton" && p.canton === company.canton ? [{ slug: p.slug, nom: nomCanton(p.canton, langue, CANTON_NAMES[p.canton] ?? p.canton) }]
                : p.type === "secteur" && p.secteur === company.sector ? [{ slug: p.slug, nom: nomSecteur(p.secteur, langue) }] : [],
              ).map(p => <Link key={p.slug} href={cheminLangue(`/emploi/${p.slug}`, langue)} className="lien-emploi">{t("pied.emploiCanton", { canton: p.nom })}</Link>)}
            </nav>
          </div>

          {/* Right sidebar */}
          <div className="company-sidebar" style={{ position: "sticky", top: 80, display: "flex", flexDirection: "column", gap: 16 }}>
            {(company.website_url || offres.length > 0) && (
              <BlocOffresEmploi t={t} url={company.website_url} companyId={company.id} companyName={company.name} jobs={offres} total={totalOffres} slug={company.slug} independante={!company.is_subscribed} className="liens-desktop" />
            )}

            {company.description && (
              <div className="about-desktop" style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 18, padding: "20px" }}>
                <h2 className="bloc-offres-titre" style={{ marginBottom: 10 }}>{t("fiche.aPropos")}</h2>
                <p style={{ fontSize: 14.5, color: "var(--text-muted)", lineHeight: 1.7 }}>{company.description}</p>
              </div>
            )}


            {/* Le bloc « Tags » a été retiré.

                Il redisait le secteur en minuscules : « Alimentation »
                devenait « #food #nutrition #agroalimentaire ». Ces mots
                n'aidaient à choisir en rien, et le secteur figure déjà en
                pastille en haut de la fiche. */}

            {company.founded_year && (
              <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, padding: "16px 20px", display: "flex", justifyContent: "space-between" }}>
                <span style={{ fontSize: 14.5, color: "var(--text-muted)" }}>{t("fiche.fondee")}</span>
                <span style={{ fontSize: 14.5, fontWeight: 700, color: "var(--text)" }}>{company.founded_year}</span>
              </div>
            )}


          </div>
        </div>

      </main>
    </div>
    </FournisseurEtatFiche>
  );
}

