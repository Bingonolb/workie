export const revalidate = 60; // ISR: Vercel CDN caches for 60s, auth/ads/filters are client-side

import type { Metadata } from "next";
import { meta } from "@/i18n/meta";
export const generateMetadata = () => meta({ titre: "meta.exploreTitre", description: "meta.exploreDescription", chemin: "/explore" });
import { fetchGridPage } from "@/lib/actions/companies";
import { largeurCouverture } from "@/lib/coverUrl";
import { ExploreClient } from "./ExploreClient";
import { getSecteursEnLigne } from "@/lib/secteursEnLigne";
import type { Company } from "@/lib/types";
import { urlFiche } from "@/lib/urlFiche";
import { langueDeLaPage, tServeur } from "@/i18n/page";

export default async function ExplorePage() {
  const t = await tServeur();
  // No searchParams — ISR requires no dynamic input.
  // Filters are applied client-side via ExploreClient → fetchGridPage (cached).
  const [{ companies: initialCompanies, total: initialTotal }, secteurs] = await Promise.all([
    langueDeLaPage().then(l => fetchGridPage({}, 0, l)).catch(() => ({ companies: [] as Company[], total: 0 })),
    getSecteursEnLigne().catch(() => [] as string[]),
  ]);

  // JSON-LD : les premières entreprises de la page, pour Google
  const BASE_URL = "https://www.workie.ch";
  const topForJsonLd = initialCompanies
    .slice(0, 30);
  const exploreJsonLd = topForJsonLd.length > 0 ? {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "name": t("meta.exploreTitre"),
    // Une liste, pas un palmarès : aucun ordre de mérite entre employeurs.
    "itemListOrder": "https://schema.org/ItemListUnordered",
    "url": `${BASE_URL}/explore`,
    "numberOfItems": topForJsonLd.length,
    "itemListElement": topForJsonLd.map((c, i) => ({
      "@type": "ListItem",
      "position": i + 1,
      "url": `${BASE_URL}${urlFiche(c)}`,
      "name": c.name,
    })),
  } : null;

  return (
    <div className="page-root">
      {exploreJsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(exploreJsonLd).replace(/<\/script>/gi, "<\\/script>") }} />
      )}
      {/* Le navigateur commence à télécharger les premières bannières dès la
          lecture du HTML, sans attendre le chargement ni l'exécution du
          JavaScript. C'est ce qui fait qu'elles sont déjà là au premier rendu
          plutôt que d'apparaître ensuite. */}
      {initialCompanies.slice(0, 8).map(c => c.cover_url && (
        <link
          key={c.id}
          rel="preload"
          as="image"
          href={largeurCouverture(c.cover_url, 640)}
          imageSrcSet={`${largeurCouverture(c.cover_url, 480)} 480w, ${largeurCouverture(c.cover_url, 640)} 640w, ${largeurCouverture(c.cover_url, 940)} 940w`}
          imageSizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px"
          fetchPriority="high"
        />
      ))}
      <main className="page-main explore-main">
        {/* Le titre de la page, pour les lecteurs d'écran et les moteurs. */}
        <h1 style={{ position: "absolute", width: 1, height: 1, margin: -1, overflow: "hidden", clipPath: "inset(50%)", whiteSpace: "nowrap" }}>{t("meta.exploreTitre")}</h1>
        <ExploreClient
          initialCompanies={initialCompanies}
          initialTotal={initialTotal}
          favIds={[]}
          flameIds={[]}
          swipeAds={[]}
          isLoggedIn={false}
          isGuest={true}
          isAdmin={false}
          initialView="grid"
          squareAds={[]}
          secteurs={secteurs.length ? secteurs : undefined}
        />
      </main>
    </div>
  );
}
