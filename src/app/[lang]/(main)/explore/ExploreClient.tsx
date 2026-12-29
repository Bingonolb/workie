"use client";

import { useT, useLangue } from "@/i18n/FournisseurLangue";
import { lireContexteUtilisateur } from "@/lib/contexteUtilisateur";
import { riche } from "@/i18n/riche";

import { useState, useMemo, useCallback, useRef, useTransition, useEffect, useLayoutEffect } from "react";
import { useSearchParams } from "next/navigation";
import { CompanyCard } from "@/components/CompanyCard";
import { prechargerCouvertures } from "@/components/CoverImage";
import { ExploreFilters } from "./ExploreFilters";
import { AdSquareCard, pubsDisponibles } from "@/components/AdSquareCard";
import { placerPubs, useColonnes } from "@/lib/placementPubs";
import { SwipeView } from "./SwipeView";
import { fetchGridPage as grilleServeur, fetchSwipePage as swipeServeur } from "@/lib/actions/companies";
import { langueDocument } from "@/i18n/langueDocument";

// Les fiches arrivent dans la langue de la page (description, sous-secteur).
const fetchGridPage: typeof grilleServeur = (f, p) => grilleServeur(f, p, langueDocument());
const fetchSwipePage: typeof swipeServeur = (f, o) => swipeServeur(f, o, langueDocument());
import { GRID_PAGE_SIZE } from "@/lib/actions/columns";
import { SECTORS } from "@/lib/types";
import type { Company } from "@/lib/types";
import type { PublicAdCampaign } from "@/lib/actions/ads";
import { lireCache, ecrireCache, CLE_CONTEXTE } from "@/lib/cacheSession";
import { useTirerPourMelanger, SEUIL_TIRAGE } from "@/lib/useTirerPourMelanger";
import { rafraichirFiches } from "@/lib/rafraichirFiches";
import { ListeOffresExplore } from "./ListeOffresExplore";
import { SwipeOffres } from "./SwipeOffres";
import { ChampRechercheOffres, MAX_TAGS, type Compris, type TagEntreprise } from "./ChampRechercheOffres";
import { noterFiltres } from "@/lib/filtresExplorer";
import { SelecteurVue } from "@/components/offres/SelecteurVue";

// Guests see the first 12 companies + 6 blurred
/**
 * Durée de vie de l'ordre d'affichage de l'explorateur.
 *
 * Trente minutes depuis la dernière visite, la même fenêtre que le swipe.
 *
 * Ce n'est ni « à chaque rafraîchissement » ni « à chaque connexion ». Rebattre
 * à chaque rafraîchissement ferait perdre l'entreprise qu'on venait de repérer
 * — on rafraîchit justement pour retrouver quelque chose. Lier l'ordre à la
 * connexion ne rebattrait presque jamais : personne ne se déconnecte.
 *
 * Le compteur repart à chaque passage, donc une session de trois heures garde
 * le même ordre du début à la fin. C'est en revenant après une pause qu'on
 * découvre autre chose — le moment où on en a envie.
 *
 * Conservé dans localStorage et non sessionStorage : sur mobile l'onglet n'est
 * jamais fermé, une mémoire liée à l'onglet ne serait donc jamais renouvelée.
 */
/** Paramètre d'URL lu au tout premier rendu, sans passer par un effet. */

const DUREE_GRAINE_MS = 30 * 60 * 1000;

/** Le rafraîchissement de la page n'est traité qu'une fois par document. */
let rechargementTraite = false;

/**
 * Dernier « retour » du navigateur (flèche, geste, bouton Retour d'une fiche).
 * La liste mémorisée n'est reprise que dans ce cas : revenir à Explorer par
 * le menu ou après une connexion doit repartir de 24 entreprises, pas de
 * tout ce qui avait été chargé auparavant.
 */
let dernierRetour = 0;

/**
 * Annonces reçues pendant cette visite, gardées en mémoire du module : elles
 * survivent au passage d'un menu à l'autre (pas à un rechargement). Sans elles,
 * chaque retour sur Explorer masquait la grille le temps de les redemander,
 * ce qui faisait clignoter tout le contenu.
 */
let annoncesVisite: { cle: string; square: PublicAdCampaign[]; swipe: PublicAdCampaign[]; vu: number } | null = null;
const DUREE_ANNONCES_MS = 5 * 60_000;
// Next redessine la page AVANT que le navigateur annonce le retour
// (« popstate » arrive après le nouveau rendu, mesuré). L'interface de
// navigation du navigateur, elle, annonce un retour (« traverse ») avant
// tout rendu. « popstate » reste en secours pour les navigateurs sans elle.
if (typeof window !== "undefined") {
  const nav = (window as unknown as { navigation?: { addEventListener: (t: string, f: (e: { navigationType?: string }) => void) => void } }).navigation;
  nav?.addEventListener("navigate", e => { if (e.navigationType === "traverse") dernierRetour = Date.now(); });
  window.addEventListener("popstate", () => { dernierRetour = Date.now(); }, { capture: true });
}

/** Où l'on en était dans la grille, pour y revenir. */
const CLE_DEFILEMENT = "workie_grille_defilement";


// Les cantons, en ordre alphabetique de leur nom affiche.
//
// Ils suivaient l'ordre federal, celui du protocole, que personne ne connait
// hors des institutions : Zurich, Berne, Lucerne, Uri, Schwytz. Un visiteur
// qui cherche Geneve la trouvait en avant-derniere position.
const CANTONS = [
  { code: "AG", name: "Argovie" },
  { code: "AI", name: "Appenzell I.Rh." },
  { code: "AR", name: "Appenzell A.Rh." },
  { code: "BL", name: "Bâle-Camp." },
  { code: "BS", name: "Bâle-Ville" },
  { code: "BE", name: "Bern" },
  { code: "FR", name: "Fribourg" },
  { code: "GE", name: "Genève" },
  { code: "GL", name: "Glaris" },
  { code: "GR", name: "Grisons" },
  { code: "JU", name: "Jura" },
  { code: "LU", name: "Lucerne" },
  { code: "NE", name: "Neuchâtel" },
  { code: "NW", name: "Nidwald" },
  { code: "OW", name: "Obwald" },
  { code: "SH", name: "Schaffhouse" },
  { code: "SZ", name: "Schwyz" },
  { code: "SO", name: "Soleure" },
  { code: "SG", name: "St-Gallen" },
  { code: "TG", name: "Thurgovie" },
  { code: "TI", name: "Tessin" },
  { code: "UR", name: "Uri" },
  { code: "VS", name: "Valais" },
  { code: "VD", name: "Vaud" },
  { code: "ZG", name: "Zug" },
  { code: "ZH", name: "Zürich" },
  // Pas un canton : les enseignes présentes dans tout le pays (canton « CH »).
  // En dernier, à part de l'ordre alphabétique.
  { code: "CH", name: "Multi-sites" },
];



/** « A-Z » ou le tri par défaut : une ancienne adresse (sort=score) retombe sur celui-ci. */
const triConnu = (v?: string | null) => (v === "name" ? "name" : "recent");

export function ExploreClient({
  initialCompanies,
  initialTotal,
  favIds: initialFavIds,
  flameIds: initialFlameIds,
  swipeAds,
  isLoggedIn: initialIsLoggedIn,
  isGuest: initialIsGuest,
  isAdmin: initialIsAdmin,
  initialView,
  initialSector,
  initialCanton,
  initialSort,
  squareAds,
  secteurs = SECTORS,
}: {
  initialCompanies: Company[];
  initialTotal: number;
  favIds: string[];
  flameIds: string[];
  swipeAds: PublicAdCampaign[];
  isLoggedIn: boolean;
  isGuest: boolean;
  secteurs?: readonly string[];
  isAdmin: boolean;
  initialView: "grid" | "swipe";
  initialSector?: string;
  initialCanton?: string;
  initialSort?: string;
  squareAds: PublicAdCampaign[];
}) {
  const t = useT();
  // La vue suit l'URL, lue auprès du routeur et non du navigateur.
  //
  // `window.location` ne convient pas ici. En arrivant depuis une autre page,
  // Next met l'adresse à jour dans un effet du routeur, qui est un composant
  // parent (`window.history.pushState`, dans app-router.js). Or les effets
  // d'un enfant s'exécutent avant ceux de son parent : au montage de cet
  // écran, `window.location.search` contient encore l'adresse de la page
  // qu'on vient de quitter. Depuis /favoris, « /explore?view=swipe » se lisait
  // donc sans paramètre, et la grille s'affichait à la place du swipe.
  //
  // `useSearchParams` lit l'état de rendu du routeur : il est juste dès le
  // premier rendu, quelle que soit la provenance.
  //
  // L'ajustement se fait pendant le rendu et seulement quand l'URL change
  // réellement de vue, jamais dans un effet : la bonne vue est peinte du
  // premier coup, et la bascule instantanée de la barre de navigation, qui
  // change l'état avant l'adresse, n'est pas écrasée au rendu suivant.
  const parametres = useSearchParams();
  const vueUrl: "grid" | "swipe" = parametres.get("view") === "swipe" ? "swipe" : initialView;
  const [view, setView] = useState<"grid" | "swipe">(vueUrl);
  const [vueUrlPrecedente, setVueUrlPrecedente] = useState<"grid" | "swipe">(vueUrl);
  if (vueUrl !== vueUrlPrecedente) {
    setVueUrlPrecedente(vueUrl);
    setView(vueUrl);
  }
  const [sector, setSector] = useState(() => (parametres.get("sector") ?? initialSector ?? ""));
  const [canton, setCanton] = useState(() => (parametres.get("canton") ?? initialCanton ?? ""));
  const [langue, setLangue] = useState(() => (parametres.get("langue") ?? ""));
  const [sort, setSort] = useState(() => triConnu(parametres.get("sort") ?? initialSort));
  // Ce qu'on explore : les entreprises ou leurs offres (« ?vue=offres »).
  // Même ajustement pendant le rendu que pour `view` : l'adresse fait foi.
  const vueListeUrl: "entreprises" | "offres" = parametres.get("vue") === "offres" ? "offres" : "entreprises";
  const [vueListe, setVueListe] = useState(vueListeUrl);
  const [vueListeUrlPrec, setVueListeUrlPrec] = useState(vueListeUrl);
  if (vueListeUrl !== vueListeUrlPrec) {
    setVueListeUrlPrec(vueListeUrl);
    setVueListe(vueListeUrl);
  }
  const [contrat, setContrat] = useState(() => parametres.get("contrat") ?? "");
  const [metier, setMetier] = useState(() => parametres.get("metier") ?? "");
  // Recherche libre de la vue Offres (« vendeur 80% anglais »).
  const [rechercheOffres, setRechercheOffres] = useState(() => parametres.get("q") ?? "");
  // Même ajustement que pour la vue : une recherche lancée depuis la loupe
  // (« Voir les offres pour … ») arrive par l'adresse sans recharger la page.
  const qUrl = parametres.get("q") ?? "";
  const [qUrlPrecedent, setQUrlPrecedent] = useState(qUrl);
  if (qUrl !== qUrlPrecedent) {
    setQUrlPrecedent(qUrl);
    setRechercheOffres(qUrl);
  }
  // Entreprises en tag dans la vue Offres (« ?entreprise=rolex,swatch »). L'état
  // ne garde que leurs adresses ; les noms viennent de la recherche, ou de la
  // réponse quand on arrive par un lien.
  const entreprisesUrl = parametres.get("entreprise") ?? "";
  const [entreprises, setEntreprises] = useState(entreprisesUrl);
  const [entreprisesUrlPrecedent, setEntreprisesUrlPrecedent] = useState(entreprisesUrl);
  if (entreprisesUrl !== entreprisesUrlPrecedent) {
    setEntreprisesUrlPrecedent(entreprisesUrl);
    setEntreprises(entreprisesUrl);
  }
  const [nomsEntreprises, setNomsEntreprises] = useState<Record<string, string>>({});
  const noterNoms = useCallback((l: TagEntreprise[]) => setNomsEntreprises(n =>
    l.every(e => n[e.slug] === e.name) ? n : { ...n, ...Object.fromEntries(l.map(e => [e.slug, e.name])) }), []);
  const tags: TagEntreprise[] = entreprises.split(",").filter(Boolean).slice(0, MAX_TAGS).map(slug => ({ slug, name: nomsEntreprises[slug] ?? slug }));
  const changerTags = useCallback((l: TagEntreprise[]) => { noterNoms(l); setEntreprises(l.map(e => e.slug).join(",")); }, [noterNoms]);
  const [comprisSwipe, setComprisSwipe] = useState<Compris>(null);
  const [comprisListe, setComprisListe] = useState<Compris>(null);

  // null = auth not yet resolved (loading). Avoids flash of cadenas for logged-in users.
  const [isLoggedIn, setIsLoggedIn] = useState(initialIsLoggedIn);
  const [isAdmin, setIsAdmin] = useState(initialIsAdmin);
  // Repris de la mémoire : sans cela les flammes partaient éteintes à chaque
  // navigation et s'allumaient une fois le réseau revenu, souvent après les
  // images — d'où l'impression qu'elles surgissaient.
  const memoireContexte = typeof window !== "undefined"
    ? lireCache<{ favIds: string[]; flameIds: string[] }>(CLE_CONTEXTE)
    : undefined;
  const [favIds, setFavIds] = useState<string[]>(memoireContexte?.favIds ?? initialFavIds);
  const [flameIds, setFlameIds] = useState<string[]>(memoireContexte?.flameIds ?? initialFlameIds);
  const cleAnnonces = sector.split(",")[0] ?? "";
  const annoncesConnues = annoncesVisite && annoncesVisite.cle === cleAnnonces && Date.now() - annoncesVisite.vu < DUREE_ANNONCES_MS ? annoncesVisite : null;
  const [squareAdsState, setSquareAdsState] = useState<PublicAdCampaign[]>(annoncesConnues?.square ?? squareAds);
  const [swipeAdsState, setSwipeAdsState] = useState<PublicAdCampaign[]>(annoncesConnues?.swipe ?? swipeAds);

  // Graine de mélange, propre à la session.
  //
  // L'explorateur affichait toujours les mêmes entreprises en tête : le menu
  // paraissait inutile puisqu'on y voyait toujours la même chose. L'ordre est
  // désormais tiré d'une graine, sur la totalité du catalogue.
  //
  // Elle doit rester stable tant qu'on navigue, sinon la pagination
  // répéterait ou sauterait des entreprises ; et changer à la visite suivante,
  // pour qu'on découvre autre chose. sessionStorage donne exactement ça : une
  // valeur par onglet, effacée à la fermeture.
  const [graine, setGraine] = useState<number>(() => {
    if (typeof window === "undefined") return 0;
    try {
      const brut = localStorage.getItem("workie_graine");
      if (brut) {
        const { valeur, vue } = JSON.parse(brut) as { valeur: number; vue: number };
        // Toujours valable : on reprend le même ordre. Rafraîchir la page ou
        // passer d'un menu à l'autre ne doit rien rebattre — on rafraîchit
        // souvent pour retrouver ce qu'on regardait, pas pour tout perdre.
        if (Date.now() - vue < DUREE_GRAINE_MS) {
          localStorage.setItem("workie_graine", JSON.stringify({ valeur, vue: Date.now() }));
          return valeur;
        }
      }
    } catch { /* stockage indisponible : on tire une graine sans mémoire */ }

    const nouvelle = Math.floor(Math.random() * 100);
    try {
      localStorage.setItem("workie_graine", JSON.stringify({ valeur: nouvelle, vue: Date.now() }));
    } catch { /* sans conséquence : l'ordre sera simplement retiré au prochain chargement */ }
    return nouvelle;
  });
  // applyFilters est mémorisé une fois pour toutes : il lit la graine ici,
  // sinon il garderait celle d'avant un nouveau mélange.
  const graineRef = useRef(graine);
  useEffect(() => { graineRef.current = graine; }, [graine]);

  // État de la grille conservé d'un aller-retour à l'autre : revenir sur
  // l'explorateur ne doit pas tout recharger ni replacer l'utilisateur en haut
  // d'une liste différente.
  const etatMemorise = (() => {
    if (typeof window === "undefined") return null;
    try {
      // Rafraîchir la page repart de zéro : la mémoire sert au retour depuis
      // une fiche, pas à figer la liste. Après avoir tout chargé, un
      // rafraîchissement redonnait toute la liste, sans « voir plus » ni
      // publicité.
      // Une seule fois par chargement de document : le retour depuis une fiche,
      // dans la même visite, retrouve toujours sa place.
      if (!rechargementTraite) {
        rechargementTraite = true;
        const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
        if (nav?.type === "reload") sessionStorage.removeItem("workie_grille");
      }
      const brut = sessionStorage.getItem("workie_grille");
      if (!brut) return null;
      const e = JSON.parse(brut) as { graine: number; sector: string; canton: string; langue?: string; sort: string; companies: Company[]; total: number; page: number; site?: string };
      // Un état constitué avec d'autres filtres ou une autre graine n'a plus
      // de sens : on repart du serveur plutôt que d'afficher un mélange bâtard.
      //
      // La comparaison porte sur les états, pas sur les propriétés du serveur.
      // Elle testait `e.sort === (initialSort ?? "")`, or `sort` s'initialise à
      // « recent » faute de paramètre d'URL : « recent » ne valant jamais « »,
      // aucun état mémorisé n'était accepté. On rechargeait donc les 24
      // premières entreprises à chaque retour, et l'enregistrement suivant
      // écrasait la liste complète par ces 24. L'ordre restait le bon, la
      // graine étant stable une demi-heure, ce qui masquait la panne.
      const memeContexte = e.graine === graine
        && e.sector === sector && e.canton === canton && (e.langue ?? "") === langue && e.sort === sort
        // La langue du site : une liste gardée en français (textes et ordre des
        // langues) ne se ressert pas sur la page allemande.
        && e.site === langueDocument();
      if (!memeContexte || !Array.isArray(e.companies) || e.companies.length === 0) return null;
      // Retour (flèche, geste) : tout ce qui était chargé, à la même place.
      // Arrivée par le menu : les 24 premières de la même liste, affichées
      // aussitôt, plutôt que des cartes grises puis une liste qui surgit.
      if (Date.now() - dernierRetour <= 3000) return { ...e, retour: true };
      return { ...e, companies: e.companies.slice(0, GRID_PAGE_SIZE), page: 0, retour: false };
    } catch { return null; }
  })();

  // Position de défilement, retenue à part de l'état de la grille : l'écrire
  // dans le même enregistrement obligerait à re-sérialiser la liste entière à
  // chaque pixel parcouru.
  //
  // Elle n'est reprise que si la grille elle-même l'est. Sur une liste
  // différente — autres filtres, autre mélange — retomber au même pixel
  // n'aurait aucun sens.
  const [defilementInitial] = useState<number | null>(() => {
    if (typeof window === "undefined" || !etatMemorise?.retour) return null;
    try {
      const v = Number(sessionStorage.getItem(CLE_DEFILEMENT));
      return Number.isFinite(v) && v > 0 ? v : null;
    } catch { return null; }
  });

  // Server-driven company list + total count
  // La liste affichée provient-elle d'une requête mélangée ?
  //
  // Le premier rendu vient du serveur, donc d'un ordre non mélangé. Sans ce
  // drapeau, cette liste était enregistrée comme si elle l'était, puis
  // restituée à la visite suivante — et la suite de la pagination, elle,
  // arrivait bien mélangée. Les deux ordres se mélangeaient : mesuré en
  // production, 5 entreprises en double sur 144 chargées.
  const [melangeApplique, setMelangeApplique] = useState(false);
  // Mélange impossible à obtenir (réseau, mise en ligne) : ordre du serveur.
  const [ordreServeur, setOrdreServeur] = useState(false);
  // La liste part de celle du serveur, et c'est délibéré : le premier rendu du
  // client doit reproduire le HTML reçu, sinon React détecte un écart et
  // reconstruit l'arbre — ce qui produit justement un clignotement.
  //
  // Le remplacement a lieu juste après, dans un effet de disposition, donc
  // avant que le navigateur peigne. C'est ce qui fait disparaître l'entreprise
  // fantôme : la liste non mélangée du serveur n'est jamais affichée.
  const [companies, setCompanies] = useState<Company[]>(initialCompanies);

  // Faux tant que la liste affichée n'est pas celle qu'on veut montrer.
  // On affiche alors des cartes grises aux mêmes dimensions plutôt que la
  // liste du serveur, qui serait remplacée sous les yeux de l'utilisateur.
  const [pretAAfficher, setPretAAfficher] = useState(true);
  // La grille attend les annonces (au plus 0,9 s) avant de s'afficher : posées
  // après coup, elles poussaient toutes les cartes vers le bas.
  const [pubsRecues, setPubsRecues] = useState(annoncesConnues !== null);
  // Rechargement de secours réussi : le garde-fou est remis à zéro.
  useEffect(() => { try { sessionStorage.removeItem("w_recharge"); } catch { /* */ } }, []);
  const [attenteFinie, setAttenteFinie] = useState(false);
  useEffect(() => { const t = setTimeout(() => setAttenteFinie(true), 900); return () => clearTimeout(t); }, []);
  const grilleVisible = pretAAfficher && (pubsRecues || attenteFinie);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [isPending, startTransition] = useTransition();

  // Préchargement des bannières encore hors écran du lot courant.
  //
  // La version précédente tirait l'URL stockée telle quelle, soit 1600 px de
  // large, pour chaque entreprise de la liste. Ces téléchargements entraient en
  // concurrence avec les images réellement visibles et retardaient l'affichage
  // au lieu de l'accélérer. On demande désormais la largeur d'une carte, et on
  // laisse passer le premier rendu avant de commencer.
  useEffect(() => {
    const t = setTimeout(() => {
      prechargerCouvertures(companies.slice(6).map(c => c.cover_url), 640);
    }, 600);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lecture des paramètres d'URL au montage.
  //
  // useLayoutEffect et non useEffect : la page étant servie depuis le cache, le
  // serveur rend toujours la grille, et c'est le client qui bascule sur le
  // swipe quand l'URL le demande. Avec useEffect, la bascule survient après le
  // premier affichage — on voit donc la grille apparaître puis céder la place
  // aux cartes. Ici elle a lieu avant que le navigateur peigne, sans à-coup.
  // Exception assumée à la règle « pas de setState dans un effet ».
  //
  // Le premier rendu doit reproduire le HTML du serveur, sinon React
  // reconstruit l'arbre et l'écran clignote. La correction ne peut donc pas
  // avoir lieu pendant le rendu — elle doit venir juste après, et avant que le
  // navigateur peigne. C'est précisément ce que useLayoutEffect permet, et la
  // seule façon d'éviter que la liste non mélangée du serveur soit visible.
  /* eslint-disable react-hooks/set-state-in-effect */
  useLayoutEffect(() => {
    // Reprise de ce que l'utilisateur regardait, avant peinture.
    if (etatMemorise) {
      setCompanies(etatMemorise.companies);
      setTotal(etatMemorise.total);
      setPage(etatMemorise.page);
      setMelangeApplique(true);
      // La copie peut dater : on la remet à jour juste après l'affichage.
      void rafraichirFiches(etatMemorise.companies).then(frais => { if (frais) setCompanies(frais); });
      return;
    }
    // Sinon la liste du serveur va être remplacée : on masque la grille pour
    // ne pas la montrer une fraction de seconde.
    setPretAAfficher(false);

    // Réessaie un appel qui échoue (503 pendant chaque mise en ligne, coupure
    // réseau) : 1 s, 2 s puis 4 s. Sans cela, un seul échec laissait la page
    // figée sur 24 entreprises, sans bouton « voir plus » ni publicité.
    const avecReprises = async <T,>(f: () => Promise<T>): Promise<T> => {
      for (let essai = 0; ; essai++) {
        try { return await f(); }
        catch (e) { if (essai >= 3) throw e; await new Promise(res => setTimeout(res, 1000 * 2 ** essai)); }
      }
    };
    const sp = new URLSearchParams(window.location.search);
    const urlSector = sp.get("sector") ?? "";
    const urlCanton = sp.get("canton") ?? "";
    const urlLangue = sp.get("langue") ?? "";
    const urlSort   = triConnu(sp.get("sort"));

    // Les filtres et la vue sont déjà pris en compte à l'initialisation des
    // états correspondants : les corriger ici forçait un rendu de plus, avec
    // un affichage intermédiaire visible à l'écran.
    // Le `finally` n'est pas une précaution de principe : sans lui, un appel
    // qui échoue laisse `pretAAfficher` à faux pour toujours, et la grille
    // reste bloquée sur ses six cartes grises, sans erreur et sans retour
    // possible autrement qu'en rechargeant. Or cet appel échoue vraiment :
    // il répond 503 pendant chaque mise en production, le temps que Vercel
    // bascule d'une version à l'autre, et à la moindre coupure réseau.
    // En cas d'échec, la liste rendue par le serveur reste affichée : elle
    // n'est pas mélangée, ce qui est très préférable à un écran vide.
    if (urlSector || urlCanton || urlLangue || urlSort !== "recent") {
      startTransition(async () => {
        try {
          const result = await avecReprises(() => fetchGridPage(
            { sector: urlSector || undefined, canton: urlCanton || undefined, langue: urlLangue || undefined, sort: urlSort || undefined, graine },
            0,
          ));
          setCompanies(result.companies);
          setTotal(result.total);
          setMelangeApplique(true);
        } catch {
          // On garde la liste du serveur, et la suite se charge dans son ordre.
          setOrdreServeur(true);
        } finally {
          setPretAAfficher(true);
        }
      });
    } else if (!etatMemorise) {
      // La page arrive du cache, donc rendue sans graine : sans ce rappel, la
      // grille afficherait éternellement le même ordre et le mélange ne
      // servirait à rien. On ne le fait qu'en l'absence d'état mémorisé —
      // sinon on écraserait ce que l'utilisateur était en train de regarder.
      startTransition(async () => {
        try {
          const result = await avecReprises(() => fetchGridPage({ graine }, 0));
          if (result.companies.length > 0) {
            setCompanies(result.companies);
            setTotal(result.total);
            setMelangeApplique(true);
          }
        } catch {
          setOrdreServeur(true);
        } finally {
          setPretAAfficher(true);
        }
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Hydrate auth state + ads client-side (page is ISR/CDN-cached, no cookies in SSR)
  useEffect(() => {
    // Une publicité vise un secteur : avec plusieurs cochés, on prend le premier.
    const sectorParam = sector ? `&sector=${encodeURIComponent(sector.split(",")[0])}` : "";
    // Les annonces partent seules : elles attendaient la réponse du compte,
    // ce qui les faisait arriver après la grille.
    // Déjà reçues pendant la visite : rien à redemander, rien ne bouge.
    if (annoncesConnues) return;
    fetch(`/api/ads/active?${sectorParam}`).then(r => r.json()).then(ads => {
      if (ads.squareAds) setSquareAdsState(ads.squareAds);
      if (ads.swipeAds) setSwipeAdsState(ads.swipeAds);
      annoncesVisite = { cle: cleAnnonces, square: ads.squareAds ?? [], swipe: ads.swipeAds ?? [], vu: Date.now() };
    }).catch(() => { /* sans annonce */ }).finally(() => setPubsRecues(true));
    lireContexteUtilisateur<{ isLoggedIn: boolean; isAdmin: boolean; favIds: string[]; flameIds: string[] }>().then(ctx => {
      setIsLoggedIn(ctx.isLoggedIn);
      setIsAdmin(ctx.isAdmin);
      ecrireCache(CLE_CONTEXTE, ctx);
      setFavIds(ctx.favIds);
      setFlameIds(ctx.flameIds);
    }).catch(() => { /* leave defaults */ });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Listen for instant view switch from BottomNav/NavLinks (no server round-trip)
  useEffect(() => {
    const handler = (e: Event) => setView((e as CustomEvent<"grid" | "swipe">).detail);
    window.addEventListener("workie:view", handler);
    return () => window.removeEventListener("workie:view", handler);
  }, []);

  // L'URL doit refléter l'état complet (filtres + vue), pas seulement la vue.
  // L'ancienne version réécrivait « /explore » ou « /explore?view=swipe » en
  // dur, ce qui effaçait sector/canton/sort : un lien filtré n'était pas
  // partageable et un rechargement perdait les filtres.
  const syncUrl = useCallback((s: string, c: string, l: string, so: string, v: string, vl: string, ct: string, rq: string, mt = "", en = "", ecrire = true) => {
    const p = new URLSearchParams();
    if (vl === "offres") p.set("vue", "offres");
    if (vl === "offres" && rq.trim()) p.set("q", rq.trim());
    if (vl === "offres" && en) p.set("entreprise", en);
    if (s) p.set("sector", s);
    if (c) p.set("canton", c);
    if (l) p.set("langue", l);
    if (vl === "offres" && ct) p.set("contrat", ct);
    if (vl === "offres" && mt) p.set("metier", mt);
    if (so && so !== "recent" && vl !== "offres") p.set("sort", so);
    // Retenu pour les menus : on revient d'une autre page avec ses filtres.
    noterFiltres(p);
    if (!ecrire) return;
    if (v === "swipe") p.set("view", "swipe");
    const qs = p.toString().replace(/%2C/g, ",");
    const target = `/explore${qs ? `?${qs}` : ""}`;
    if (window.location.pathname + window.location.search !== target) {
      window.history.replaceState({}, "", target);
    }
  }, []);

  // Au montage, l'URL fait déjà foi — on ne la réécrit qu'après un changement,
  // sinon on écraserait les paramètres d'arrivée avant leur lecture.
  const didMountRef = useRef(false);
  useEffect(() => {
    const premier = !didMountRef.current;
    didMountRef.current = true;
    syncUrl(sector, canton, langue, sort, view, vueListe, contrat, rechercheOffres, metier, entreprises, !premier);
  }, [sector, canton, langue, sort, view, vueListe, contrat, rechercheOffres, metier, entreprises, syncUrl]);

  // La vue swipe occupe exactement l'écran et ne défile pas.
  //
  // Elle défilait de 56 px auparavant — la hauteur de la barre de navigation,
  // que .page-root ne déduisait pas de son 100dvh. Ce débattement minuscule
  // suffisait à gâcher le geste : le verrou de direction du glissement rendait
  // la main au navigateur dès qu'un mouvement partait vers le bas, et une fois
  // en butée il n'y avait plus rien à faire défiler. Le geste était mort pour
  // toute sa durée et la carte semblait figée.
  //
  // Le verrou posé sur le corps du document plutôt que sur un conteneur : la
  // barre du bas est en position fixe et la barre du haut collante, aucune des
  // deux ne se laisse contenir proprement par un parent en hauteur figée.
  useEffect(() => {
    if (view !== "swipe") return;
    document.body.classList.add("mode-swipe");
    return () => document.body.classList.remove("mode-swipe");
  }, [view]);

  // Re-fetch from page 0 whenever filters/sort change
  const applyFilters = useCallback((
    newSector: string,
    newCanton: string,
    newLangue: string,
    newSort: string,
  ) => {
    setSector(newSector);
    setCanton(newCanton);
    setLangue(newLangue);
    setSort(newSort);
    setPage(0);
    startTransition(async () => {
      try {
        const result = await fetchGridPage(
          { sector: newSector || undefined, canton: newCanton || undefined, langue: newLangue || undefined, sort: newSort || undefined, graine: graineRef.current },
          0,
        );
        setCompanies(result.companies);
        setTotal(result.total);
        setMelangeApplique(true);
      } catch {
        /* filtre non appliqué : la liste précédente reste, plutôt qu'un vide */
      }
    });
  }, []);

  // Les filtres de l'adresse font foi. Arriver depuis un lien interne
  // (« Genève » dans le pied de page, un secteur sur l'accueil) réutilise
  // cette page sans la recharger : sans cette relecture, la liste et le
  // compteur du bouton Filtres restaient ceux d'avant, et le canton touché
  // ne filtrait rien. Un filtre posé depuis le panneau met déjà l'état à
  // jour : l'adresse le rejoint, l'égalité évite tout second chargement.
  const filtresAdresse = `${parametres.get("sector") ?? ""}|${parametres.get("canton") ?? ""}|${parametres.get("langue") ?? ""}`;
  useEffect(() => {
    const [s, c, l] = filtresAdresse.split("|");
    // Synchronisation avec une source extérieure (l'adresse) : exception
    // assumée à la règle, comme pour la vue plus haut.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (s !== sector || c !== canton || l !== langue) applyFilters(s, c, l, sort);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtresAdresse]);

  // Nouveau mélange demandé en tirant vers le bas, en haut de la grille.
  // Les filtres restent ; seul l'ordre change, et il est mémorisé comme
  // l'ordre automatique : revenir d'une fiche retrouve ce nouvel ordre.
  const [melangeEnCours, setMelangeEnCours] = useState(false);
  const [newFrom, setNewFrom] = useState<number>(-1);
  const remelanger = useCallback(async () => {
    if (melangeEnCours) return;
    let nouvelle = graineRef.current;
    while (nouvelle === graineRef.current) nouvelle = Math.floor(Math.random() * 100);
    setMelangeEnCours(true);
    try {
      const result = await fetchGridPage(
        { sector: sector || undefined, canton: canton || undefined, langue: langue || undefined, sort: sort || undefined, graine: nouvelle },
        0,
      );
      try { localStorage.setItem("workie_graine", JSON.stringify({ valeur: nouvelle, vue: Date.now() })); } catch { /* sans mémoire */ }
      graineRef.current = nouvelle;
      setGraine(nouvelle);
      setCompanies(result.companies);
      setTotal(result.total);
      setPage(0);
      setNewFrom(0);
      setMelangeApplique(true);
      window.scrollTo(0, 0);
    } catch {
      /* réseau indisponible : l'ordre actuel reste */
    } finally {
      setMelangeEnCours(false);
    }
  }, [melangeEnCours, sector, canton, langue, sort]);

  const handleFilter = useCallback((key: string, value: string | undefined) => {
    // Vue Offres : les filtres changent l'état, la liste d'offres se recharge
    // d'elle-même ; inutile de recharger les entreprises qu'on ne voit pas.
    if (vueListe === "offres") {
      if (key === "contrat") setContrat(value ?? "");
      else if (key === "metier") setMetier(value ?? "");
      else if (key === "sector") setSector(value ?? "");
      else if (key === "canton") setCanton(value ?? "");
      else if (key === "langue") setLangue(value ?? "");
      return;
    }
    const newSector = key === "sector" ? (value ?? "") : sector;
    const newCanton = key === "canton" ? (value ?? "") : canton;
    const newLangue = key === "langue" ? (value ?? "") : langue;
    const newSort   = key === "sort"   ? (value ?? "recent") : sort;
    applyFilters(newSector, newCanton, newLangue, newSort);
  }, [sector, canton, langue, sort, applyFilters, vueListe]);

  const handleClear = useCallback(() => {
    setContrat("");
    setMetier("");
    if (vueListe === "offres") {
      setRechercheOffres(""); setEntreprises(""); setSector(""); setCanton(""); setLangue(""); return; }
    applyFilters("", "", "", "recent");
  }, [applyFilters, vueListe]);

  // Bascule Entreprises | Offres. Les filtres communs sont gardés ; en
  // revenant aux entreprises, leur liste est rechargée avec ces filtres
  // (ils ont pu changer pendant qu'on regardait les offres).
  const changerVueListe = useCallback((v: "entreprises" | "offres") => {
    if (v === vueListe) return;
    setVueListe(v);
    if (v === "entreprises") applyFilters(sector, canton, langue, sort);
    window.scrollTo(0, 0);
  }, [vueListe, applyFilters, sector, canton, langue, sort]);


  /**
   * Photos du lot suivant, téléchargées et décodées à l'avance.
   *
   * On précharge les images, pas les données : la requête de données prend
   * quelques dizaines de millisecondes, alors que 24 photos représentent
   * l'essentiel de l'attente. Au clic, le rendu est immédiat parce que les
   * images sont déjà dans le cache du navigateur.
   *
   * Une version antérieure réutilisait aussi la promesse de données ; elle
   * renvoyait un lot vide au moment du clic et la liste ne grandissait plus.
   * Le gain ne valait pas le risque : la récupération des données reste dans
   * loadMore, là où elle a toujours fonctionné.
   */
  useEffect(() => {
    // Pendant un changement de filtre, total et liste sont encore les
    // anciens : précharger maintenant demandait une page pour rien, puis la
    // redemandait une fois la nouvelle liste arrivée.
    if (isPending) return;
    if ((page + 1) * GRID_PAGE_SIZE >= total) return;

    // requestIdleCallback : on ne dispute pas la bande passante aux images
    // encore en cours de chargement dans le lot visible.
    const lancer = () => {
      fetchGridPage(
        { sector: sector || undefined, canton: canton || undefined, langue: langue || undefined, sort: sort || undefined, graine },
        page + 1,
      )
        .then(r => prechargerCouvertures(r.companies.map(c => c.cover_url), 640))
        .catch(() => { /* le clic refera la requête */ });
    };

    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    const surIdle = typeof w.requestIdleCallback === "function";
    const id = surIdle
      ? w.requestIdleCallback!(lancer, { timeout: 2500 })
      : window.setTimeout(lancer, 1500);
    return () => {
      if (surIdle) (window as unknown as { cancelIdleCallback: (i: number) => void }).cancelIdleCallback(id);
      else clearTimeout(id);
    };
  }, [page, sector, canton, langue, sort, total, graine, isPending]);

  const loadMore = async () => {
    if (loadingMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const result = await fetchGridPage(
        { sector: sector || undefined, canton: canton || undefined, langue: langue || undefined, sort: sort || undefined, graine: melangeApplique ? graine : undefined },
        nextPage,
      );
      setCompanies(prev => {
        setNewFrom(prev.length);
        return [...prev, ...result.companies];
      });
      setPage(nextPage);
    } catch {
      // Page restée ouverte pendant une mise en ligne : l'appel au serveur
      // porte un ancien nom et échoue. On recharge la page une fois (en
      // gardant les filtres de l'adresse) au lieu d'un bouton qui ne fait rien.
      try {
        if (sessionStorage.getItem("w_recharge") !== "1") {
          sessionStorage.setItem("w_recharge", "1");
          window.location.reload();
          return;
        }
      } catch { /* stockage indisponible */ }
    } finally {
      setLoadingMore(false);
    }
  };

  // Position de la première publicité dans la grille.
  //
  // Elle était conservée dans une ref, lue et écrite pendant le rendu : React
  // interdit cela — une ref n'est pas suivie, donc l'affichage peut ne pas se
  // mettre à jour quand elle change, et l'appel à Math.random rendait le rendu
  // non reproductible. C'est un état calculé une fois, pas une référence.
  //
  // Le premier emplacement est placé sous la ligne de flottaison, et non à la
  // quatrieme carte. Le serveur ne rend aucune publicite : la page est mise en
  // cache pour tout le monde, la liste arrive ensuite par un appel qui aboutit
  // vers 1,6 seconde. Inserer alors une carte au milieu de ce qui est deja
  // affiche pousse tout le reste vers le bas, sous les yeux du lecteur. Mesure
  // avant correction sur /explore : 0,053 de decalage cumule, une seule
  // secousse, et zero des que les publicites etaient retirees.
  //
  // Plus bas, l'insertion ne deplace que des cartes que personne n'a encore
  // vues. Rien n'est perdu cote recettes : l'impression est comptee quand la
  // carte entre dans l'ecran, pas quand elle est posee dans la page.
  const [decalagePub] = useState<number>(() => {
    if (typeof window === "undefined") return 9;
    try {
      const memorise = sessionStorage.getItem("w_ad_off");
      if (memorise !== null) return parseInt(memorise, 10);
      const tire = 8 + Math.floor(Math.random() * 3);
      sessionStorage.setItem("w_ad_off", String(tire));
      return tire;
    } catch {
      return 9;
    }
  });

  // Swipe uses its own fetched pool (random offset) — pass empty so SwipeView fetches immediately
  const swipeCompanies: Company[] = [];

  // Conserve l'état pour le retour sur la page. Sans cela, revenir depuis un
  // autre menu rechargeait tout et replaçait l'utilisateur en haut d'une liste
  // qui n'était plus la même — on perdait ce qu'on était en train de regarder.
  useEffect(() => {
    // Rien n'est enregistré tant que la liste vient du rendu serveur :
    // la restituer plus tard produirait un ordre bâtard, et des doublons.
    if (typeof window === "undefined" || companies.length === 0 || !melangeApplique) return;
    try {
      sessionStorage.setItem("workie_grille", JSON.stringify({
        graine, sector, canton, langue, sort, companies, total, page, site: langueDocument(),
      }));
    } catch {
      // Quota dépassé : le confort disparaît, la page continue de fonctionner.
    }
  }, [graine, sector, canton, langue, sort, companies, total, page, melangeApplique]);

  // Retenir où l'on en est, tant qu'on est bien dans la grille. En vue swipe
  // la page ne défile pas : y enregistrer zéro effacerait la position.
  useEffect(() => {
    if (view !== "grid") return;
    let planifie = false;
    const surDefilement = () => {
      if (planifie) return;
      planifie = true;
      requestAnimationFrame(() => {
        planifie = false;
        try { sessionStorage.setItem(CLE_DEFILEMENT, String(Math.round(window.scrollY))); } catch { /* quota */ }
      });
    };
    window.addEventListener("scroll", surDefilement, { passive: true });
    return () => window.removeEventListener("scroll", surDefilement);
  }, [view]);

  // Y revenir. La position ne peut pas être rétablie d'un seul coup : au
  // premier rendu la page n'a pas encore sa hauteur définitive, et le
  // navigateur ramènerait le défilement à son maximum du moment. On réessaie
  // donc à chaque image jusqu'à ce que la page soit assez haute, sans dépasser
  // une quarantaine d'images.
  //
  // Le moindre geste annule la reprise : si la main a déjà repris le contrôle,
  // lui arracher la page serait pire que de ne rien faire.
  useEffect(() => {
    if (defilementInitial === null) return;
    let annule = false;
    let essais = 0;
    const abandonner = () => { annule = true; };

    const tenter = () => {
      if (annule || essais++ > 40) return;
      window.scrollTo(0, defilementInitial);
      if (Math.abs(window.scrollY - defilementInitial) > 4) requestAnimationFrame(tenter);
    };
    requestAnimationFrame(tenter);

    window.addEventListener("wheel", abandonner, { once: true, passive: true });
    window.addEventListener("touchstart", abandonner, { once: true, passive: true });
    window.addEventListener("keydown", abandonner, { once: true });
    return () => {
      annule = true;
      window.removeEventListener("wheel", abandonner);
      window.removeEventListener("touchstart", abandonner);
      window.removeEventListener("keydown", abandonner);
    };
  }, [defilementInitial]);

  // Le bouton n'apparaît qu'une fois le mélange appliqué. Cliquer avant
  // aurait ajouté des pages mélangées à la suite d'une première page qui ne
  // l'était pas — d'où des entreprises en double. L'attente est de l'ordre de
  // la centaine de millisecondes, le temps du défilement jusqu'au bouton.
  // « Voir plus » reste possible même si le mélange n'a pas pu être obtenu :
  // la suite se charge alors dans l'ordre de la liste déjà affichée.
  const hasMore = (melangeApplique || ordreServeur) && (page + 1) * GRID_PAGE_SIZE < total;


  // Rien tant qu'on ne sait pas qui regarde.
  //
  // Les publicités arrivaient par leur propre appel, étaient posées dans la
  // grille, puis retirées dès qu'on apprenait que le visiteur n'est pas
  // connecté : deux remaniements de la grille coup sur coup, et une secousse
  // mesurée à 0,079 sur /explore en visiteur. On attend de savoir.
  // Plafond de fréquence appliqué avant le placement, figé au chargement des
  // annonces : une annonce posée ne disparaît plus en laissant un trou.
  const [adsForGrid, setAdsForGrid] = useState<PublicAdCampaign[]>([]);
  // Arrivées après l'affichage : jamais dans ce qui est déjà à l'écran.
  const [pubsAPartirDe, setPubsAPartirDe] = useState(0);
  const grilleVisibleRef = useRef(false);
  const nbCartesRef = useRef(0);
  useEffect(() => {
    if (grilleVisibleRef.current && squareAdsState.length) setPubsAPartirDe(nbCartesRef.current);
    setAdsForGrid(pubsDisponibles(squareAdsState));
  }, [squareAdsState]);
  useEffect(() => { grilleVisibleRef.current = grilleVisible; nbCartesRef.current = companies.length; }, [grilleVisible, companies.length]);
  const retirerPub = useCallback((id: string) => setAdsForGrid(l => l.filter(p => p.id !== id)), []);
  const grilleRef = useRef<HTMLDivElement>(null);
  const colonnesGrille = useColonnes(grilleRef);
  void decalagePub;

  const current = {
    sector: sector || undefined,
    canton: canton || undefined,
    langue: langue || undefined,
    sort: sort !== "recent" ? sort : undefined,
    view: view as "grid" | "swipe",
  };

  const tirage = useTirerPourMelanger(view === "grid" && pretAAfficher, remelanger);

  // Un métier tapé dans la vue Entreprises : la liste des offres, déjà filtrée.
  const versOffres = (q: string) => { if (!q.trim()) return; setEntreprises(""); setRechercheOffres(q.trim()); changerVueListe("offres"); };

  const champEntreprises = <ChampRechercheOffres mode="entreprises" q="" onQ={versOffres} onTags={l => { setRechercheOffres(""); changerTags(l); changerVueListe("offres"); }} />;

  const selecteur = <SelecteurVue vue={vueListe} onChange={changerVueListe} />;

  if (view === "swipe") {
    // Swipe des offres : mêmes filtres que la liste d'offres, même sélecteur.
    // Le paquet repart de zéro quand un filtre change (clé).
    if (vueListe === "offres") {
      return (
        <div className="vue-swipe">
          <ExploreFilters
            sectors={secteurs}
            cantons={CANTONS}
            current={{ ...current, contrat: contrat || undefined, metier: metier || undefined }}
            onFilter={handleFilter}
            onClear={handleClear}
            avant={selecteur}
            offres
            collante={false}
            apres={<ChampRechercheOffres q={rechercheOffres} onQ={setRechercheOffres} compris={comprisSwipe} tags={tags} onTags={changerTags} />}
          />
          <SwipeOffres key={`${sector}|${canton}|${langue}|${contrat}|${metier}|${entreprises}|${rechercheOffres.trim()}`} filtres={{ sector, canton, langue, contrat, metier, entreprises, q: rechercheOffres }} onCompris={setComprisSwipe} onNoms={noterNoms} />
        </div>
      );
    }
    return (
      <div className="vue-swipe">
        <ExploreFilters
          sectors={secteurs}
          cantons={CANTONS}
          current={current}
          collante={false}
          onFilter={(key, value) => {
            if (key === "sector") applyFilters(value ?? "", canton, langue, sort);
            else if (key === "canton") applyFilters(sector, value ?? "", langue, sort);
            else if (key === "langue") applyFilters(sector, canton, value ?? "", sort);
          }}
          onClear={() => applyFilters("", "", "", sort)}
          avant={selecteur}
          apres={champEntreprises}
        />
        <SwipeView
          key={`${sector}-${canton}-${langue}`}
          companies={swipeCompanies}
          initialFavIds={favIds}
          initialFlameIds={flameIds}
          isLoggedIn={isLoggedIn}
          isAdmin={isAdmin}
          filters={{ sector: sector || undefined, canton: canton || undefined }}
          swipeAds={swipeAdsState}
        />
      </div>
    );
  }

  if (vueListe === "offres") {
    return (
      <>
        <ExploreFilters
          sectors={secteurs}
          cantons={CANTONS}
          current={{ ...current, contrat: contrat || undefined, metier: metier || undefined }}
          onFilter={handleFilter}
          onClear={handleClear}
          avant={selecteur}
          offres
          apres={<ChampRechercheOffres q={rechercheOffres} onQ={setRechercheOffres} compris={comprisListe} tags={tags} onTags={changerTags} />}
        />
        <ListeOffresExplore filtres={{ sector, canton, langue, contrat, metier, entreprises }} noms={tags.map(x => x.name)} onNoms={noterNoms} q={rechercheOffres} pubs={squareAdsState} onCompris={setComprisListe} />
      </>
    );
  }

  // Plus de mur pour les visiteurs : toute la grille, la pagination et les
  // publicités, comme pour un compte.
  const visibleCompanies = companies;

  return (
    <>
      <ExploreFilters
        sectors={secteurs}
        cantons={CANTONS}
        current={current}
        onFilter={handleFilter}
        onClear={handleClear}
        avant={selecteur}
        apres={champEntreprises}
      />

      {/* Le bandeau « 1020 entreprises disponibles » a été retiré.
          Il disait au visiteur ce que le bas de page lui dit déjà, et il
          arrivait une seconde après l'affichage, une fois connue la réponse à
          « qui regarde ? » : la grille descendait alors de soixante-quinze
          pixels sous les yeux du lecteur. Mesuré à 0,079 de décalage cumulé
          sur /explore, la seule secousse de la page. */}

      {/* Indicateur du geste « tirer pour mélanger ». Hors du flux : il ne
          pousse rien, la grille ne bouge pas sous le doigt. */}
      {/* La grille elle-même descend sous le doigt et révèle une roue de
          chargement classique au-dessus. Pendant le chargement elle reste
          entrouverte, puis remonte. */}
      <div style={{ position: "relative" }}>
        <div aria-live="polite" style={{
          position: "absolute", top: 0, left: 0, right: 0,
          height: melangeEnCours ? 60 : tirage,
          display: "flex", alignItems: "center", justifyContent: "center",
          overflow: "hidden", pointerEvents: "none",
          transition: tirage > 0 ? "none" : "height 0.3s cubic-bezier(.2,.8,.2,1)",
        }}>
          {/* Roue d'activité à la manière du système iOS : 8 rayons fins
              qui apparaissent un à un pendant qu'on tire, sans tourner, puis
              tournent par crans une fois le chargement lancé. */}
          {(tirage > 0 || melangeEnCours) && (
            <svg width="28" height="28" viewBox="0 0 28 28" aria-label={melangeEnCours ? t("explorer.chargement") : undefined}
              style={{ animation: melangeEnCours ? "roue-tirage 0.8s steps(8) infinite" : undefined }}>
              {Array.from({ length: 8 }, (_, i) => {
                const visibles = Math.min(8, Math.floor((tirage / SEUIL_TIRAGE) * 8));
                // En rotation, une traînée : le rayon de tête est plein, les
                // suivants s'estompent.
                const opacite = melangeEnCours ? 0.22 + 0.78 * (i / 7) : (i < visibles ? 0.85 : 0);
                return (
                  <rect key={i} x="12.75" y="2" width="2.5" height="7.5" rx="1.25" fill="var(--text-muted)"
                    transform={`rotate(${i * 45} 14 14)`} opacity={opacite} />
                );
              })}
              <style>{`@keyframes roue-tirage { to { transform: rotate(360deg); } }`}</style>
            </svg>
          )}
        </div>
      <div style={{
        opacity: isPending ? 0.5 : 1,
        transform: `translateY(${melangeEnCours ? 60 : tirage}px)`,
        transition: tirage > 0 ? "opacity 0.15s" : "opacity 0.15s, transform 0.3s cubic-bezier(.2,.8,.2,1)",
      }}>
        {visibleCompanies.length === 0 && !isPending ? (
          <div style={{ textAlign: "center", padding: "80px 0", color: "var(--text-muted)" }}>
            <p style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>{t("explorer.aucune")}</p>
            <p style={{ fontSize: 14 }}>{t("explorer.autresFiltres")}</p>
          </div>
        ) : (
          <>
            <div ref={grilleRef} className="explore-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "44px 30px" }}>
              {!grilleVisible ? (
                /* Cartes grises aux dimensions exactes des vraies : la liste
                   du serveur va être remplacée, l'afficher la ferait
                   disparaître sous les yeux de l'utilisateur — c'est
                   l'entreprise « fantôme » qu'on voyait passer en haut. */
                Array.from({ length: 6 }, (_, i) => (
                  <div key={`attente-${i}`} className="company-card" aria-hidden="true" style={{
                    background: "var(--surface)", border: "1px solid var(--border)",
                    borderRadius: 20, overflow: "hidden",
                  }}>
                    <div className="card-cover img-placeholder" style={{ height: 210 }} />
                    <div style={{ padding: "12px 14px 14px", display: "flex", flexDirection: "column", gap: 9 }}>
                      <div style={{ height: 12, width: "45%", borderRadius: 4, background: "var(--surface3)" }} />
                      <div style={{ height: 11, width: "90%", borderRadius: 4, background: "var(--surface3)" }} />
                      <div style={{ height: 11, width: "65%", borderRadius: 4, background: "var(--surface3)" }} />
                    </div>
                  </div>
                ))
              ) : (() => {
                const items: React.ReactNode[] = [];
                // Publicités par bloc de rangées, grille arrêtée sur une rangée
                // pleine tant qu'il reste des entreprises (voir placementPubs).
                placerPubs(visibleCompanies, adsForGrid, colonnesGrille, hasMore, 0, pubsAPartirDe).forEach(caseGrille => {
                  if (caseGrille.type === "pub") {
                    items.push(<AdSquareCard key={`pub-${caseGrille.bloc}`} ad={caseGrille.pub} onMasquee={retirerPub} />);
                    return;
                  }
                  const c = caseGrille.carte, i = caseGrille.index;
                  const isNew = newFrom >= 0 && i >= newFrom;
                  const delay = isNew ? Math.min((i - newFrom) * 40, 400) : 0;
                  items.push(
                    <div
                      key={c.id}
                      style={isNew ? {
                        animation: `cardIn 0.35s ease-out both`,
                        animationDelay: `${delay}ms`,
                      } : undefined}
                    >
                      <CompanyCard
                        company={c}
                        isFav={favIds.includes(c.id)}
                        isLoggedIn={isLoggedIn}
                        priority={i < 8}
                      />
                    </div>
                  );
                });
                return items;
              })()}
            </div>


            {/* Load more for logged-in users */}
            {hasMore && (
              <div style={{ textAlign: "center", marginTop: 40 }}>
                <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 16 }}>
                  {riche(t("explorer.surTotal", { n: companies.length, total }), { b: c => <span style={{ color: "var(--text)", fontWeight: 700 }}>{c}</span> })}
                </p>
                <button
                  onClick={loadMore}
                  disabled={loadingMore}
                  style={{
                    padding: "12px 32px", borderRadius: 12, border: "1px solid var(--border2)",
                    background: "var(--surface)", color: "var(--text)", cursor: loadingMore ? "not-allowed" : "pointer",
                    fontSize: 14, fontWeight: 700, opacity: loadingMore ? 0.6 : 1, transition: "all 0.15s",
                  }}
                  onMouseEnter={e => { if (!loadingMore) { (e.currentTarget as HTMLButtonElement).style.background = "var(--surface2)"; (e.currentTarget as HTMLButtonElement).style.borderColor = "var(--text-muted)"; }}}
                  onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = "var(--surface)"; (e.currentTarget as HTMLButtonElement).style.borderColor = "var(--border2)"; }}
                >
                  {loadingMore ? t("explorer.chargementCourt") : t("explorer.plus", { n: Math.min(GRID_PAGE_SIZE, total - companies.length) })}
                </button>
              </div>
            )}
          </>
        )}
      </div>
      </div>
    </>
  );
}