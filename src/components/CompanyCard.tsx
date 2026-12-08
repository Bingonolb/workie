"use client";

import { useT, useLangue } from "@/i18n/FournisseurLangue";
import { nomVille } from "@/i18n/lieux";

import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useState, useTransition } from "react";
import {Flame} from "lucide-react";
import { toggleFavorite } from "@/lib/actions/favorites";
import { useFicheProche } from "@/lib/useFicheProche";
import { oublier, CLE_FAVORIS, CLE_PROFIL, CLE_CONTEXTE } from "@/lib/cacheSession";
import type { Company } from "@/lib/types";
import { SECTOR_COLORS } from "@/lib/types";
import { CoverImage } from "@/components/CoverImage";
import { logoAffichable } from "@/lib/logo";
import { useEtatSynchronise } from "@/lib/useEtatSynchronise";
import { urlFiche } from "@/lib/urlFiche";
import { useFavorisInvite, basculerFavoriInvite } from "@/lib/favorisInvite";

const SECTOR_GRADIENTS: Record<string, string> = {
  "Tech":                  "linear-gradient(135deg, #6d28d9 0%, #1e40af 100%)",
  "Finance":               "linear-gradient(135deg, #1d4ed8 0%, #0f172a 100%)",
  "Assurances":            "linear-gradient(135deg, #0284c7 0%, #1e3a5f 100%)",
  "Pharma":                "linear-gradient(135deg, #059669 0%, #0c2d20 100%)",
  "Santé":                 "linear-gradient(135deg, #10b981 0%, #064e3b 100%)",
  "Conseil":               "linear-gradient(135deg, #d97706 0%, #7c2d12 100%)",
  "Industrie":             "linear-gradient(135deg, #475569 0%, #0f172a 100%)",
  "Automobile":            "linear-gradient(135deg, #4f46e5 0%, #1e1b4b 100%)",
  "Horlogerie & Joaillerie":            "linear-gradient(135deg, #ea580c 0%, #431407 100%)",
  "Alimentation":          "linear-gradient(135deg, #65a30d 0%, #1a2e05 100%)",
  "Agriculture":           "linear-gradient(135deg, #4d7c0f 0%, #1a2e05 100%)",
  "Éducation & Recherche": "linear-gradient(135deg, #0891b2 0%, #0c4a6e 100%)",
  "Sport":                 "linear-gradient(135deg, #c2410c 0%, #431407 100%)",
  "Mode & Luxe":                  "linear-gradient(135deg, #db2777 0%, #500724 100%)",
  // Porte par les fiches importees avant la separation des deux metiers.
  "Sports & Fashion":      "linear-gradient(135deg, #db2777 0%, #500724 100%)",
  "Transport":             "linear-gradient(135deg, #0d9488 0%, #134e4a 100%)",
  "Énergie":               "linear-gradient(135deg, #ca8a04 0%, #451a03 100%)",
  "Matières premières":    "linear-gradient(135deg, #b45309 0%, #292524 100%)",
};

function getCoverGradient(sector: string, sectorColor: string): string {
  return SECTOR_GRADIENTS[sector] ?? `linear-gradient(135deg, ${sectorColor} 0%, #0f172a 100%)`;
}

function getInitials(name: string): string {
  const words = name.trim().replace(/[^a-zA-ZÀ-ÿ\s]/g, " ").trim().split(/\s+/);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}



// Neutral blur placeholder — shows instantly before the real image loads
const BLUR_DATA_URL = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiPjxyZWN0IHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMDIwMzAiLz48L3N2Zz4=";

export function CompanyCard({ company, isFav = false, isLoggedIn = false, priority = false, loading = "eager" }: {
  company: Company;
  isFav?: boolean;
  isLoggedIn?: boolean;
  priority?: boolean;
  loading?: "eager" | "lazy";
}) {
  const t = useT();
  const langue = useLangue();
  const router = useRouter();
  const refProche = useFicheProche(urlFiche(company), company.cover_url);
  // Suit la propriété : sur /explore, page statique, le favori n'est connu
  // qu'après l'arrivée du contexte. Figé, l'état laissait la flamme éteinte
  // sur une entreprise pourtant enregistrée.
  const [favCompte, setFav] = useEtatSynchronise(isFav);
  // Sans compte, le favori vit dans le navigateur (lib/favorisInvite).
  const favorisInvite = useFavorisInvite();
  const fav = isLoggedIn ? favCompte : favorisInvite.has(company.id);
  const [score, setScore] = useEtatSynchronise(Number(company.score));
  const [coverFailed, setCoverFailed] = useState(false);
  const [logoLoaded, setLogoLoaded] = useState(false);
  const [pending, startTransition] = useTransition();
  const sectorColor = SECTOR_COLORS[company.sector] ?? "#8b5cf6";
  const aUnePhoto = Boolean(company.cover_url) && !coverFailed;

  const handleFav = (e: React.MouseEvent) => {
    e.preventDefault();
    // Le clic ne doit jamais ouvrir la fiche (la carte entière est un lien).
    e.stopPropagation();
    if (!isLoggedIn) { basculerFavoriInvite(company.id); return; }
    const prev = fav;
    const prevScore = score;
    const next = !fav;
    setFav(next);
    if (next) setScore(s => s + 1);
    else setScore(s => Math.max(0, s - 1));
    startTransition(async () => {
      try {
        await toggleFavorite(company.id);
        // La liste des favoris et le profil viennent de changer : ce qui est
        // en memoire est faux. On l'oublie plutot que de le reecrire, la
        // prochaine page le redemandera une fois.
        oublier(CLE_FAVORIS, CLE_PROFIL, CLE_CONTEXTE);
      }
      catch { setFav(prev); setScore(prevScore); }
    });
  };

  return (
    <Link
      ref={refProche}
      href={urlFiche(company)}
      aria-label={t("fiche.voirFiche", { nom: company.name })}
      style={{ textDecoration: "none", display: "block" }}
      // Le survol et le premier contact restent : ils couvrent le cas d'une
      // carte deja visible au chargement, avant que l'observateur ne se mette
      // en route. `useFicheProche` ne demande qu'une fois par adresse, donc
      // ces deux-ci ne font pas double emploi.
      onPointerEnter={() => router.prefetch(urlFiche(company))}
      onTouchStart={() => router.prefetch(urlFiche(company))}
    >
      {/* Le panneau reste.
          Il a ete retire un temps, au profit d'une photo flottante et d'un
          texte pose sur le fond, a la maniere d'Airbnb. Sans bordure, les
          fiches n'avaient plus de limite : la ou s'arretait l'une et ou
          commencait l'autre ne se lisait plus, et la grille donnait des carres
          en suspens plutot qu'un ensemble ordonne. Le cadre n'etait pas le
          probleme, c'est lui qui tient la grille.

          Ce qui manquait etait l'espace entre les fiches, traite dans la
          grille, et le poids de la description, ramenee a deux lignes. */}
      <div className="company-card" style={{
        background: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: 16,
        overflow: "hidden",
        cursor: "pointer",
      }}>
        {/* Cover */}
        <div className="card-cover" style={{
          height: 210, position: "relative", overflow: "hidden",
          // Sans photo, le dégradé du secteur tient lieu de couverture. La
          // carte allait chercher une image fabriquée à la demande, qui
          // revenait vide : un aplat gris à la place de la photo. Le dégradé
          // est immédiat, ne demande aucune requête et ne peut pas échouer.
          background: aUnePhoto ? "var(--surface2)" : getCoverGradient(company.sector, sectorColor),
        }}>
          {aUnePhoto && (
            <CoverImage
              src={company.cover_url!}
              color={company.cover_color}
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px"
              priority={priority}
            />
          )}

          {/* Voile sombre sous la photo.
              Il montait à 0,82 en bas, ce qui suffit sur une image sombre et
              pas sur une image claire : le nom en blanc devenait illisible sur
              les couvertures lumineuses. Il commence plus haut et va plus loin,
              de sorte que le nom se lise quelle que soit la photo. */}
          <div className="card-voile" style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, rgba(0,0,0,0.18) 0%, transparent 30%, rgba(0,0,0,0.5) 62%, rgba(0,0,0,0.88) 100%)" }} />

          {/* Le secteur, seulement quand rien de plus precis ne le dit.
              « COMMERCE » en haut, « Distribution et mode » en bas de la meme
              photo, « #commerce » sous la description : la carte nommait trois
              fois l'activite, dont deux fois au meme endroit. Le sous-secteur
              est le plus precis des trois, c'est lui qu'on garde ; le badge ne
              sert plus que de repli. */}
          {!company.subsector && company.sector && (
          <div className="card-surphoto" style={{
            position: "absolute", top: 11, left: 11,
            background: "rgba(0,0,0,0.45)",
            backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)",
            borderRadius: 50, padding: "3px 10px", fontSize: 11.5, fontWeight: 700,
            color: "#fff", letterSpacing: "0.04em", textTransform: "uppercase",
            border: "1px solid rgba(255,255,255,0.12)",
          }}>
            {company.sector}
          </div>
          )}

          {/* Le compteur de flammes est descendu avec les autres chiffres.
              Il occupait le coin superieur droit, colle au bouton favori, qui
              est lui aussi une flamme : deux flammes voisines dont l'une
              compte et l'autre agit. On ne savait pas laquelle cliquer.

              Le coin ne porte plus qu'une seule chose, et c'est la commande. */}

          {/* Flame / Favorite */}
          <button
            type="button"
            onClick={handleFav}
            disabled={pending}
            aria-pressed={fav}
            aria-label={fav ? t("fiche.retirerFavorisNom", { nom: company.name }) : t("fiche.ajouterFavorisNom", { nom: company.name })}
            style={{
              position: "absolute", top: 8, right: 8,
              width: 40, height: 40, borderRadius: "50%",
              background: fav ? "rgba(249,115,22,0.88)" : "rgba(13,13,19,0.55)",
              border: fav ? "1px solid rgba(249,115,22,0.5)" : "1px solid rgba(255,255,255,0.12)",
              display: "flex", alignItems: "center", justifyContent: "center",
              cursor: "pointer", transition: "all 0.18s",
            }}
          >
            {/* Deux flammes superposées dont l'opacité se croise.
                Le cercle avait bien une transition, mais le remplissage d'un
                SVG bascule d'un coup : l'icône claquait pendant que le fond
                fondait. L'état arrive après l'affichage — il vient de
                /api/user/context — donc ce changement est systématiquement
                visible, et c'est ce qui donnait l'impression d'une apparition
                brutale. */}
            <span style={{ position: "relative", width: 15, height: 15, display: "block" }} aria-hidden="true">
              <Flame size={15} fill="none" color="rgba(255,255,255,0.7)"
                     style={{ position: "absolute", inset: 0, opacity: fav ? 0 : 1, transition: "opacity 0.18s" }} />
              <Flame size={15} fill="#fff" color="#fff"
                     style={{ position: "absolute", inset: 0, opacity: fav ? 1 : 0, transition: "opacity 0.18s" }} />
            </span>
          </button>

          {/* Bottom: logo/initials + company name */}
          <div className="card-surphoto" style={{ position: "absolute", bottom: 12, left: 12, right: 60, display: "flex", alignItems: "flex-end", gap: 9 }}>
            {/* Logo or initials */}
            <div style={{ flexShrink: 0, width: 38, height: 38, borderRadius: 9, overflow: "hidden", position: "relative",
              background: logoLoaded ? "#fff" : `${sectorColor}33`,
              border: logoLoaded ? "1.5px solid rgba(255,255,255,0.25)" : `1.5px solid ${sectorColor}66`,
            }}>
              {/* Initials — hidden once logo loads */}
              {!logoLoaded && (
                <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 900, color: "#fff", letterSpacing: "-0.02em" }}>
                  {getInitials(company.name)}
                </div>
              )}
              {/* Logo — seulement s'il est hébergé chez nous (voir logoAffichable) */}
              {logoAffichable(company.logo_url) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoAffichable(company.logo_url)!}
                  alt=""
                  width={38}
                  height={38}
                  loading="eager"
                  onLoad={() => setLogoLoaded(true)}
                  onError={() => setLogoLoaded(false)}
                  style={{
                    position: "absolute", inset: 0,
                    width: "100%", height: "100%",
                    objectFit: "contain", padding: 3,
                    opacity: logoLoaded ? 1 : 0,
                    transition: "opacity 0.25s ease",
                  }}
                />
              )}
            </div>

            <div style={{ minWidth: 0 }}>
              <p className="card-company-name" style={{
                fontSize: 17.5, fontWeight: 700, color: "#fff",
                letterSpacing: "-0.02em", lineHeight: 1.2,
                display: "-webkit-box", WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical", overflow: "hidden",
              } as React.CSSProperties}>
                {company.name}
                {company.is_verified && (
                  <svg viewBox="0 0 22 22" style={{ display: "inline", verticalAlign: "middle", marginLeft: 5, width: 15, height: 15, flexShrink: 0 }} aria-label={t("fiche.verifiee")}>
                    {/* Rayon 10,5 et non 11 : un cercle qui touche les bords de son cadre
                        y est rogné au rendu et perd sa rondeur. */}
                    <circle cx="11" cy="11" r="10.5" fill="#1D9BF0" />
                    <path d="M9.5 15.5l-4-4 1.4-1.4 2.6 2.6 5.6-5.6 1.4 1.4z" fill="#fff" />
                  </svg>
                )}
              </p>
              {company.subsector && (
                // 62 % de blanc descendait sous le seuil de lisibilité sur les
                // photos claires : 82 % et une ombre discrète suffisent.
                <p style={{ fontSize: 12.5, fontWeight: 500, color: "rgba(255,255,255,0.82)", marginTop: 3, textShadow: "0 1px 2px rgba(0,0,0,0.4)" }}>{company.subsector}</p>
              )}
            </div>
          </div>
        </div>

        {/* Corps de la carte.
            Il empilait quatre blocs : la note, la description, une rangee de
            puces a icones, puis trois etiquettes. Les etiquettes redisaient le
            secteur en minuscules et n'ont jamais decide d'un clic ; la fiche
            les porte deja. Le reste tenait sur une ligne.

            Ne restent donc que deux choses : ce que fait l'entreprise, et les
            chiffres qui la situent. */}
        <div className="card-corps" style={{ padding: "16px 16px 18px" }}>
          {/* Ordinateur (grille d'Explorer) : le nom passe sous la photo, comme
              le titre sous une vidéo. Le texte posé sur l'image, agrandie en
              16/9, faisait affiche plutôt que fiche. Caché ailleurs (CSS). */}
          <div className="card-entete">
            <div className="card-entete-logo">
              {logoAffichable(company.logo_url) && logoLoaded
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={logoAffichable(company.logo_url)!} alt="" width={40} height={40} />
                : <span>{getInitials(company.name)}</span>}
            </div>
            <div style={{ minWidth: 0 }}>
              <p className="card-entete-nom">
                {company.name}
                {company.is_verified && (
                  <svg viewBox="0 0 22 22" style={{ display: "inline", verticalAlign: "-2px", marginLeft: 6, width: 15, height: 15 }} aria-label={t("fiche.verifiee")}>
                    <circle cx="11" cy="11" r="10.5" fill="#1D9BF0" />
                    <path d="M9.5 15.5l-4-4 1.4-1.4 2.6 2.6 5.6-5.6 1.4 1.4z" fill="#fff" />
                  </svg>
                )}
              </p>
              <p className="card-entete-activite">{company.subsector || company.sector}</p>
            </div>
          </div>
          {/* Description : deux lignes, coupees net, sans bouton.
              La carte entiere est deja un lien vers la fiche. Y ajouter un
              « plus » creait deux cibles concurrentes dans le meme bloc.

              La hauteur est reservee meme quand le texte tient sur une ligne,
              sans quoi la ligne de chiffres se pose a des hauteurs
              differentes d'une carte a l'autre et la rangee parait assemblee
              plutot que composee. */}
          {company.description && (
            <p className="card-description" style={{
              fontSize: 14, color: "var(--text-sub)", lineHeight: 1.62,
              marginBottom: 14, minHeight: 45,
              display: "-webkit-box", WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical", overflow: "hidden",
            } as React.CSSProperties}>
              {company.description}
            </p>
          )}

          {/* Une ligne de texte, ou la ville et le score se suivent : chaque
              donnee avait sa puce, son icone et son cadre, et la ville seule
              mobilisait une epingle et une rangee entiere pour un mot. */}
          <div className="card-meta" style={{
            display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap",
            fontSize: 13.5, color: "var(--text-muted)", minHeight: 20,
          }}>
            <span>{nomVille(company.city, langue)}</span>
            {score > 0 && (
              <>
                <Separateur />
                <span className="card-score" style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                  <Flame size={12} fill="#f97316" color="#f97316" aria-hidden="true" />
                  <span style={{ color: "#f97316", fontWeight: 700 }}>{score}</span>
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}

function Separateur() {
  // En var(--border2) le point disparaissait : c'est la couleur d'un trait de
  // cadre, pensee pour s'effacer. Un separateur doit se voir juste assez pour
  // qu'on sente ou une donnee s'arrete, sans peser autant que les donnees.
  return <span aria-hidden="true" style={{ color: "var(--text-muted)", opacity: 0.45 }}>&middot;</span>;
}

