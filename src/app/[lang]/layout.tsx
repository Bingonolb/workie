import type { Metadata, Viewport } from "next";
import { VERSION_CARTE } from "@/lib/versionCarte";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  minimumScale: 1,
  viewportFit: "cover",
  colorScheme: "dark light",
  themeColor: [
    { media: "(prefers-color-scheme: dark)",  color: "#0d0d0f" },
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
  ],
};
import { Inter } from "next/font/google";
import "../globals.css";
import { notFound } from "next/navigation";
import { OUVERTES, estOuverte, LOCALE_INTL, LANGUE_PAR_DEFAUT, COOKIE_LANGUE } from "@/i18n/config";
import { messagesDe } from "@/i18n/serveur";
import { creerTraducteur } from "@/i18n/traduire";
import fr from "@/i18n/messages/fr.json";
import { FournisseurLangue } from "@/i18n/FournisseurLangue";
import { Suspense } from "react";
import { QueryProvider } from "@/providers/QueryProvider";
import { ThemeProvider } from "@/providers/ThemeProvider";
import { CookieBanner } from "@/components/CookieBanner";
import { WelcomeModal } from "@/components/WelcomeModal";
import { SessionKeepAlive } from "@/components/SessionKeepAlive";

/**
 * Une seule police, servie depuis notre propre domaine.
 *
 * Le site s'en remettait à la police du système : Segoe UI sous Windows, San
 * Francisco sur Mac, autre chose ailleurs. Le site n'avait donc pas le même
 * visage selon la machine, ce qu'aucune plateforme sérieuse ne se permet.
 *
 * Inter est la grotesque libre la plus proche de la tradition helvétique, ce
 * qui tombe bien pour un service suisse : la neutralité y est un parti pris,
 * pas une absence de choix. `next/font` la télécharge à la compilation et la
 * sert depuis notre origine, ce qui satisfait `font-src 'self'` sans ouvrir
 * la politique de sécurité à un hébergeur tiers, et supprime le clignotement
 * d'une police chargée après coup.
 */
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--police",
  weight: ["400", "500", "600", "700", "800"],
});


// La carte du site entier (voir /api/og/site), dans la langue de la page. Les
// fiches et les offres déclarent la leur. L'ancienne image fixe annonçait
// « 1000 entreprises suisses », un chiffre devenu faux : elle est retirée.
const ogUrl = (langue: string) => `https://www.workie.ch/api/og/site?l=${langue}&v=${VERSION_CARTE}`;

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang: brute } = await params;
  const langue = estOuverte(brute) ? brute : LANGUE_PAR_DEFAUT;
  const t = creerTraducteur(langue, await messagesDe(langue), fr);
  return {
  metadataBase: new URL("https://www.workie.ch"),
  title: {
    default: t("meta.siteTitre"),
    template: "%s · Workie",
  },
  description: t("meta.siteDescription"),
  keywords: ["emploi suisse", "employeurs suisses", "offres d'emploi suisse", "entreprises suisses", "chercher du travail en suisse", "workie"],
  authors: [{ name: "Workie", url: "https://www.workie.ch" }],
  creator: "Workie",
  publisher: "Workie",
  alternates: { canonical: "https://www.workie.ch" },
  openGraph: {
    siteName: "Workie",
    locale: langue === "de" ? "de_CH" : "fr_CH",
    type: "website",
    url: "https://www.workie.ch",
    images: [{ url: ogUrl(langue), width: 1200, height: 630, alt: t("meta.siteTitre"), type: "image/jpeg" }],
  },
  twitter: {
    card: "summary_large_image",
    site: "@workiech",
    images: [ogUrl(langue)],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  },
  };
}

const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Workie",
  alternateName: ["workie.ch"],
  url: "https://www.workie.ch",
  description: "Découvrez les entreprises suisses et trouvez leurs offres d'emploi.",
  inLanguage: "fr-CH",
  potentialAction: {
    "@type": "SearchAction",
    target: { "@type": "EntryPoint", urlTemplate: "https://www.workie.ch/explore?q={search_term_string}" },
    "query-input": "required name=search_term_string",
  },
};

const orgSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Workie",
  url: "https://www.workie.ch",
  // Le fichier déclaré ici n'a jamais existé : /icon.svg répond 404, et
  // l'icône du site est servie par Next à /icon.png. Google lit ce champ pour
  // le logo du panneau de connaissance ; une adresse morte lui donnait donc
  // une image de moins, sans erreur visible nulle part.
  logo: "https://www.workie.ch/icon.png",
  sameAs: [],
  contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: "contact@workie.ch", availableLanguage: ["French", "German"] },
};

/**
 * Une version de chaque page par langue ouverte, générée et mise en cache
 * séparément. Une langue non ouverte (ou inventée) répond 404 : elle n'est
 * jamais servie à moitié traduite.
 */
export function generateStaticParams() {
  return OUVERTES.map(lang => ({ lang }));
}
// Pas de `dynamicParams = false` ici : il s'appliquerait aussi aux segments
// en dessous, et refuserait toute fiche d'entreprise non générée d'avance.
// Une langue fermée est refusée plus bas (notFound).

export default async function RootLayout({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!estOuverte(lang)) notFound();
  const messages = await messagesDe(lang);
  return (
    <html lang={LOCALE_INTL[lang]} className={inter.variable}>
      <head>
        <link rel="preconnect" href="https://xtbdxfzbbuedlktpqpna.supabase.co" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://xtbdxfzbbuedlktpqpna.supabase.co" />
        <link rel="preconnect" href="https://js.stripe.com" crossOrigin="anonymous" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgSchema) }}
        />
        {/* Apply theme before paint to avoid flash */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){try{var t=localStorage.getItem('workie-theme');if(t==='light')document.documentElement.classList.add('light');else document.documentElement.classList.remove('light');}catch(e){}})()` }} />
        {/* Arrivée par une adresse préfixée (« /de/… », depuis Google) : la langue
            est retenue avant tout clic. Les liens du site n'ont pas de préfixe ;
            sans cela, le premier clic ramenait en français. */}
        {lang !== LANGUE_PAR_DEFAUT && (
          <script dangerouslySetInnerHTML={{ __html: `(function(){try{if(/^\\/${lang}(\\/|$)/.test(location.pathname))document.cookie="${COOKIE_LANGUE}=${lang}; Path=/; Max-Age=31536000; SameSite=Lax"+(location.protocol==="https:"?"; Secure":"")}catch(e){}})()` }} />
        )}
      </head>
      <body style={{ background: "var(--bg)", overflowX: "clip", width: "100%", position: "relative" }}>
        <a href="#main-content" className="skip-to-main">
          {creerTraducteur(lang, messages, fr)("menu.allerContenu")}
        </a>
        <FournisseurLangue langue={lang} messages={messages}>
        <ThemeProvider>
          <QueryProvider>{children}</QueryProvider>
          <SessionKeepAlive />
          <CookieBanner />
          <Suspense><WelcomeModal /></Suspense>
        </ThemeProvider>
        </FournisseurLangue>
      </body>
    </html>
  );
}
