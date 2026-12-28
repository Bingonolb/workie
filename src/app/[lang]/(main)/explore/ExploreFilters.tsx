"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Check, ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { useTransition, useState, useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

const TELEPHONE = "(max-width: 640px)";
function abonnerTelephone(rappel: () => void) {
  const m = window.matchMedia(TELEPHONE);
  m.addEventListener("change", rappel);
  return () => m.removeEventListener("change", rappel);
}
import { useVerrouDefilement } from "@/lib/useVerrouDefilement";
import { useT, useLangue } from "@/i18n/FournisseurLangue";
import { nomSecteur } from "@/i18n/secteurs";
import { nomCanton } from "@/i18n/cantons";

/** Les quatre langues de travail que les fiches peuvent porter. */
const LANGUES = ["FR", "DE", "IT", "EN"] as const;
const CONTRATS = ["CDI", "CDD", "Stage", "Apprentissage", "Temporaire", "Non précisé"] as const;

/** « GE,VD » devient ["GE", "VD"]. */
// Les métiers du filtre, des plus fournis aux plus rares. « Autres » n'y est
// pas : ce n'est pas un métier qu'on cherche.
const ORDRE_METIERS = ["vente", "technique", "sante", "finance", "informatique", "logistique", "hotellerie", "administration", "construction", "enseignement", "marketing", "droit", "securite"] as const;

function liste(valeur: string | undefined): string[] {
  return (valeur ?? "").split(",").map(v => v.trim()).filter(Boolean);
}

export function ExploreFilters({
  sectors,
  cantons,
  current,
  onFilter,
  onClear,
  avant,
  apres,
  collante = true,
  offres = false,
}: {
  sectors: readonly string[];
  cantons: { code: string; name: string }[];
  current: { sector?: string; canton?: string; langue?: string; view?: string; sort?: string; contrat?: string; metier?: string };
  onFilter?: (key: string, value: string | undefined) => void;
  onClear?: () => void;
  /** Posé avant le bouton Filtres, sur la même ligne (le choix Entreprises | Offres). */
  avant?: React.ReactNode;
  /** Posé après le bouton Filtres, sur la même ligne (la recherche des offres). */
  apres?: React.ReactNode;
  /** Collée sous le menu en défilant (grille). Pas en swipe : rien n'y défile. */
  collante?: boolean;
  /** Vue Offres : rubrique « Contrat », langue de l'annonce, pas de tri. */
  offres?: boolean;
}) {
  const t = useT();
  const langueSite = useLangue();
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [showPanel, setShowPanel] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  // Téléphone : feuille plein écran, page figée derrière. Ordinateur : simple
  // menu déroulant, la page reste libre.
  const estMobile = useSyncExternalStore(
    abonnerTelephone,
    () => window.matchMedia(TELEPHONE).matches,
    () => false,
  );
  useVerrouDefilement(showPanel && estMobile);

  const view = current.view ?? "grid";
  const sort = current.sort ?? "recent";

  /*
   * Chaque filtre porte une liste, pas une valeur.
   *
   * Cliquer un canton remplaçait le précédent : chercher « Genève ou Vaud »
   * demandait deux recherches. La règle est maintenant « ou » dans une liste,
   * « et » entre les listes, ce qui élargit la zone sans relâcher le métier.
   */
  const secteursActifs = liste(current.sector);
  const cantonsActifs = liste(current.canton);
  const languesActives = liste(current.langue);
  const contratsActifs = liste(current.contrat);
  const metiersActifs = liste(current.metier);
  const basculer = (cle: string, actuels: string[], valeur: string) => {
    const suite = actuels.includes(valeur) ? actuels.filter(v => v !== valeur) : [...actuels, valeur];
    push(cle, suite.join(",") || undefined);
  };
  const activeCount = secteursActifs.length + cantonsActifs.length + languesActives.length
    + (offres ? contratsActifs.length + metiersActifs.length : (sort !== "recent" && view !== "swipe" ? 1 : 0));

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        const btn = document.getElementById("filter-btn");
        if (!btn?.contains(e.target as Node)) setShowPanel(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const push = (key: string, value: string | undefined) => {
    if (onFilter) { onFilter(key, value); return; }
    const p = new URLSearchParams(searchParams.toString());
    if (value) p.set(key, value); else p.delete(key);
    p.delete("page");
    startTransition(() => router.push(`${pathname}?${p.toString()}`));
  };

  const clearAll = () => {
    setShowPanel(false);
    if (onClear) { onClear(); return; }
    const p = new URLSearchParams();
    if (view !== "grid") p.set("view", view);
    startTransition(() => router.push(`${pathname}${p.toString() ? `?${p}` : ""}`));
  };

  // Une ligne par rubrique : ce qu'elle filtre, ce qui est choisi. Les choix
  // ne se montrent que dans la rubrique ouverte, une seule à la fois. Tout
  // était étalé d'un coup : une cinquantaine de pastilles de quatre couleurs.
  const [rubrique, setRubrique] = useState<string | null>(null);
  type Rubrique = { cle: string; titre: string; tous: string; choix: { v: string; nom: string }[]; actifs: string[]; choisir: (v: string) => void };
  const rubriques: Rubrique[] = [
    // On cherche un poste (vendeur, comptable) avant de chercher un secteur.
    ...(offres ? [{
      cle: "metier", titre: t("filtres.metier"), tous: t("filtres.tous"), actifs: metiersActifs,
      choix: ORDRE_METIERS.map(m => ({ v: m as string, nom: t(`metiers.${m}` as Parameters<typeof t>[0]) })),
      choisir: (v: string) => basculer("metier", metiersActifs, v),
    }] : []),
    // Vue Offres : le métier suffit. Le secteur n'y reste que s'il filtre
    // déjà (choisi côté Entreprises, ou venu d'un lien) : jamais de filtre caché.
    ...(!offres || secteursActifs.length ? [{
      cle: "sector", titre: t("filtres.secteur"), tous: t("filtres.tous"), actifs: secteursActifs,
      choix: sectors.map(s => ({ v: s, nom: nomSecteur(s, langueSite) })),
      choisir: (v: string) => basculer("sector", secteursActifs, v),
    }] : []),
    {
      cle: "canton", titre: t("filtres.canton"), tous: t("filtres.tous"), actifs: cantonsActifs,
      choix: cantons.map(c => ({ v: c.code, nom: nomCanton(c.code, langueSite, c.name) })),
      choisir: (v: string) => basculer("canton", cantonsActifs, v),
    },
    ...(offres ? [{
      cle: "contrat", titre: t("filtres.contrat"), tous: t("filtres.tous"), actifs: contratsActifs,
      choix: CONTRATS.map(c => ({ v: c as string, nom: t(`contrat.${c}`) })),
      choisir: (v: string) => basculer("contrat", contratsActifs, v),
    }] : []),
    // Une offre à Zurich ne sert à rien à qui ne parle pas allemand.
    {
      cle: "langue", titre: offres ? t("filtres.langueAnnonce") : t("filtres.langueTravail"), tous: t("filtres.toutes"), actifs: languesActives,
      choix: LANGUES.map(l => ({ v: l as string, nom: t(`filtres.${l}`) })),
      choisir: (v: string) => basculer("langue", languesActives, v),
    },
    ...(view !== "swipe" && !offres ? [{
      cle: "sort", titre: t("filtres.trier"), tous: t("filtres.recentes"), actifs: [sort],
      choix: [{ v: "recent", nom: t("filtres.recentes") }, { v: "score", nom: t("filtres.score") }, { v: "name", nom: t("filtres.az") }],
      choisir: (v: string) => push("sort", v === "recent" ? undefined : v),
    }] : []),
  ];
  const contenu = (
    <div className="rubriques">
      {rubriques.map(r => {
        const ouverte = rubrique === r.cle;
        const choisis = r.choix.filter(c => r.actifs.includes(c.v)).map(c => c.nom);
        const filtre = choisis.length > 0 && !(r.cle === "sort" && sort === "recent");
        return (
          <div key={r.cle} className="rubrique">
            <button type="button" className="rubrique-ligne" aria-expanded={ouverte} aria-controls={`rubrique-${r.cle}`} onClick={() => setRubrique(ouverte ? null : r.cle)}>
              <span className="rubrique-titre">{r.titre}</span>
              <span className={`rubrique-valeur${filtre ? " choisie" : ""}`}>{choisis.length ? choisis.join(", ") : r.tous}</span>
              <ChevronDown size={17} aria-hidden="true" className="rubrique-chevron" />
            </button>
            {ouverte && (
              <div id={`rubrique-${r.cle}`} className="rubrique-choix" role="group" aria-label={r.titre}>
                {r.choix.map(c => {
                  const actif = r.actifs.includes(c.v);
                  return (
                    <button key={c.v} type="button" aria-pressed={actif} onClick={() => r.choisir(c.v)}>
                      {actif && <Check size={14} strokeWidth={2.8} aria-hidden="true" />}{c.nom}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <>
    {collante && <BarreSelonDefilement />}
    <div className={collante ? "barre-explorer" : undefined} style={{ marginBottom: 20, opacity: isPending ? 0.65 : 1, transition: "opacity 0.15s" }}>
      <div className={apres ? "ligne-filtres" : undefined} style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 8 }}>
        <div className="barre-boutons">
        {avant}

        {/* Filtres button */}
        <div style={{ position: "relative" }}>
          <button
            id="filter-btn"
            aria-expanded={showPanel}
            aria-controls="filter-panel"
            onClick={() => setShowPanel(v => !v)}
            style={{
              display: "flex", alignItems: "center", gap: 7,
              height: 42, padding: "0 16px", borderRadius: 12,
              border: showPanel || activeCount > 0 ? "1px solid var(--text)" : "1px solid var(--border2)",
              background: showPanel || activeCount > 0 ? "var(--surface2)" : "var(--surface)",
              color: activeCount > 0 ? "var(--text)" : "var(--text-muted)",
              cursor: "pointer", fontSize: 13, fontWeight: 600, transition: "all 0.15s",
            }}
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            <span>{t("filtres.bouton")}</span>
            {activeCount > 0 && (
              <span style={{ background: "var(--encre)", color: "var(--encre-texte)", borderRadius: 50, fontSize: 10, fontWeight: 800, padding: "1px 6px", minWidth: 18, textAlign: "center" }}>
                {activeCount}
              </span>
            )}
          </button>

          {showPanel && !estMobile && (
            <div ref={panelRef} id="filter-panel" className="filter-panel" role="dialog" aria-label={t("filtres.bouton")}>
              {contenu}
              {activeCount > 0 && (
                <div style={{ borderTop: "1px solid var(--border)", marginTop: 18, paddingTop: 14, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <button type="button" onClick={clearAll} style={{ fontSize: 12, color: "#ef4444", background: "none", border: "none", cursor: "pointer", fontWeight: 600 }}>
                    {t("filtres.reinitialiser")}
                  </button>
                  <button type="button" onClick={() => setShowPanel(false)} style={{ padding: "7px 18px", borderRadius: 9, background: "var(--encre)", color: "var(--encre-texte)", fontWeight: 700, fontSize: 13, border: "none", cursor: "pointer" }}>
                    {t("filtres.voirResultats")}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Téléphone : une feuille plein écran posée sur le document, hors de
              la page. Trois étages fixes : en-tête, une seule zone qui défile,
              pied. Plus d'éléments « collants » dans une zone qui défile : c'est
              ce qui faisait accrocher le glissé. */}
          {showPanel && estMobile && createPortal(
            <div className="feuille-filtres" role="dialog" aria-modal="true" aria-label={t("filtres.bouton")}>
              <div className="feuille-entete">
                <p style={{ fontSize: 18, fontWeight: 800, color: "var(--text)" }}>{t("filtres.bouton")}</p>
                <button type="button" onClick={() => setShowPanel(false)} aria-label={t("filtres.fermer")} className="feuille-fermer">
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
              <div className="feuille-corps">{contenu}</div>
              <div className="feuille-pied">
                <button type="button" onClick={clearAll} disabled={activeCount === 0} className="btn btn-fantome" style={{ opacity: activeCount === 0 ? 0.4 : 1 }}>
                  {t("filtres.effacer")}
                </button>
                <button type="button" onClick={() => setShowPanel(false)} className="btn btn-encre" style={{ flex: 1 }}>
                  {t("filtres.voirResultats")}
                </button>
              </div>
            </div>,
            document.body,
          )}
        </div>
        </div>

        {apres}
      </div>

      {/* Aucune pastille de filtre, ni ici ni dans le swipe.
          Treize secteurs coches faisaient quatre rangees de pastilles : dans le
          swipe elles poussaient la flamme hors de l ecran, et dans la grille
          elles repoussaient les entreprises sous la ligne de flottaison. Ce
          qu on cherche a voir, ce sont les fiches. Le compteur du bouton
          Filtres dit combien sont actifs, le panneau dit lesquels. */}
    </div>
    </>
  );
}

/**
 * La barre Entreprises | Offres | Filtres se range quand on descend (on lit) et
 * revient dès qu'on remonte.
 * Ordinateur : deux états, une classe sur <html> (pas de :has(), voir CLAUDE.md).
 * Téléphone et tablette : la barre suit le doigt, un pixel pour un pixel, et
 * sort de sous le menu. Une animation lancée à part partait en décalage du
 * geste : elle semblait sauter.
 */
function BarreSelonDefilement() {
  const repere = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const racine = document.documentElement;
    let precedent = window.scrollY, largeur = window.innerWidth;
    let cache = 0;            // pixels de la barre rangés sous le menu
    let sens = 0, touche = false, glisse = false;
    let minuterie: ReturnType<typeof setTimeout> | undefined;

    const barre = () => repere.current?.parentElement?.querySelector<HTMLElement>(
      window.innerWidth < 700 ? ".barre-explorer .barre-boutons" : ".barre-explorer") ?? null;
    const poser = (el: HTMLElement, y: number, fixeA: number, anime = false) => {
      glisse = anime;
      el.style.transition = anime && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "transform .22s cubic-bezier(.2,.7,.2,1)" : "none";
      el.style.transform = cache > 0 ? `translate3d(0, ${-cache}px, 0)` : "";
      racine.classList.toggle("explorer-flotte", y > fixeA && cache < el.offsetHeight);
    };
    // Position de la page à partir de laquelle la barre se colle au menu.
    const collee = (el: HTMLElement) => {
      const marge = parseFloat(getComputedStyle(el).marginTop) || 0;
      return (repere.current?.getBoundingClientRect().top ?? 0) + window.scrollY + marge - 56;
    };
    const nettoyer = () => {
      clearTimeout(minuterie);
      cache = 0; glisse = false;
      document.querySelectorAll<HTMLElement>(".barre-explorer, .barre-explorer .barre-boutons").forEach(e => { e.style.transform = ""; e.style.transition = ""; });
      racine.classList.remove("explorer-cache", "explorer-flotte");
    };
    // Geste fini à mi-chemin : la barre termine son mouvement, jamais coupée en deux.
    const finir = () => {
      clearTimeout(minuterie);
      if (touche || window.innerWidth >= 1000) return;
      minuterie = setTimeout(() => {
        const el = barre();
        if (!el) return;
        const h = el.offsetHeight, y = window.scrollY, fixeA = collee(el);
        if (cache <= 0 || cache >= h) return;
        const montrer = y - fixeA < h || (sens < 0 ? h - cache > 10 : cache < 10);
        cache = montrer ? 0 : h;
        poser(el, y, fixeA, true);
      }, 110);
    };
    const maj = () => {
      // Page figée sous une fenêtre ouverte (filtres, offre) : ce n'est pas un
      // défilement, la barre garde son état.
      if (document.body.style.position === "fixed") return;
      // Sur iPhone, la page rebondit au-delà de ses bords : borné, sinon le
      // rebond du bas passerait pour une remontée.
      const y = Math.max(0, Math.min(window.scrollY, racine.scrollHeight - window.innerHeight));
      const ecart = y - precedent;
      if (window.innerWidth >= 1000) {
        // Un seuil évite que la barre clignote au moindre frémissement.
        if (y < 160) racine.classList.remove("explorer-cache");
        else if (ecart > 6) racine.classList.add("explorer-cache");
        else if (ecart < -6) racine.classList.remove("explorer-cache");
        if (Math.abs(ecart) > 6 || y < 160) precedent = y;
        return;
      }
      precedent = y;
      const el = barre();
      if (!el) return;
      if (glisse) cache = Math.max(0, -new DOMMatrix(getComputedStyle(el).transform).m42);
      if (ecart) sens = ecart;
      const fixeA = collee(el);
      cache = Math.max(0, Math.min(cache + ecart, el.offsetHeight, y - fixeA));
      poser(el, y, fixeA);
      finir();
    };
    const debutTouche = () => { touche = true; clearTimeout(minuterie); };
    const finTouche = () => { touche = false; finir(); };
    const surTaille = () => { if (window.innerWidth !== largeur) { largeur = window.innerWidth; nettoyer(); } };
    window.addEventListener("scroll", maj, { passive: true });
    window.addEventListener("resize", surTaille);
    window.addEventListener("touchstart", debutTouche, { passive: true });
    window.addEventListener("touchend", finTouche, { passive: true });
    window.addEventListener("touchcancel", finTouche, { passive: true });
    maj();
    return () => {
      window.removeEventListener("scroll", maj);
      window.removeEventListener("resize", surTaille);
      window.removeEventListener("touchstart", debutTouche);
      window.removeEventListener("touchend", finTouche);
      window.removeEventListener("touchcancel", finTouche);
      nettoyer();
    };
  }, []);
  return <div ref={repere} aria-hidden="true" />;
}
