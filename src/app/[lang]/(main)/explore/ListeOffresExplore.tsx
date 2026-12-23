"use client";

import { useEffect, useRef, useState } from "react";
import { type Compris, type TagEntreprise } from "./ChampRechercheOffres";
import type { OffreAffichee } from "@/lib/offresTypes";
import { CarteOffre, StylesCartesOffre } from "@/components/offres/CarteOffre";
import { AdSquareCard, pubsDisponibles } from "@/components/AdSquareCard";
import type { PublicAdCampaign } from "@/lib/actions/ads";
import { placerPubs, useColonnes } from "@/lib/placementPubs";
import { useT } from "@/i18n/FournisseurLangue";
import { riche } from "@/i18n/riche";
import { langueDocument } from "@/i18n/langueDocument";

const GRAS = { b: (c: React.ReactNode) => <strong style={{ color: "var(--text)" }}>{c}</strong> };

/**
 * La vue « Offres » d'Explorer : la recherche, la liste filtrée, et le
 * chargement par pages. Les cartes elles-mêmes sont dans CarteOffre.
 */

type Filtres = { sector: string; canton: string; langue: string; contrat: string; metier: string; entreprises: string };

/**
 * Dernières listes affichées pendant la visite, par recherche. Revenir d'une
 * offre ou d'un autre menu réaffiche la liste telle quelle, sans cartes grises
 * ni contenu qui disparaît puis revient ; elle se met à jour en silence.
 */
type Memoire = { offres: OffreAffichee[]; total: number; page: number; compris: Compris; vu: number };
const memoire = new Map<string, Memoire>();
const DUREE_MEMOIRE_MS = 10 * 60_000;
const lireMemoire = (cle: string) => {
  const m = memoire.get(cle);
  return m && Date.now() - m.vu < DUREE_MEMOIRE_MS ? m : null;
};


export function ListeOffresExplore({ filtres, q, pubs = [], onCompris, onNoms, noms = [] }: { filtres: Filtres; q: string; pubs?: PublicAdCampaign[]; onCompris?: (c: Compris) => void; onNoms?: (e: TagEntreprise[]) => void; noms?: string[] }) {
  // Ce qui est tapé s'affiche aussitôt ; la recherche part après une courte
  // pause dans la frappe, pas à chaque lettre.
  const t = useT();
  const grilleOffres = useRef<HTMLDivElement>(null);
  const colonnes = useColonnes(grilleOffres);
  // Même règle que la vue Entreprises : plafond appliqué avant le placement.
  const [pubsVisibles, setPubsVisibles] = useState<PublicAdCampaign[]>([]);
  useEffect(() => { setPubsVisibles(pubsDisponibles(pubs)); }, [pubs]);
  const cle = `${filtres.sector}|${filtres.canton}|${filtres.langue}|${filtres.contrat}|${filtres.metier}|${filtres.entreprises}|${q.trim()}`;
  const [depart] = useState(() => typeof window === "undefined" ? null : lireMemoire(`${cle}|${langueDocument()}`));
  const [compris, setCompris] = useState<Compris>(depart?.compris ?? null);
  const [offres, setOffres] = useState<OffreAffichee[]>(depart?.offres ?? []);
  const [total, setTotal] = useState(depart?.total ?? 0);
  const [page, setPage] = useState(depart?.page ?? 0);
  const [etat, setEtat] = useState<"chargement" | "pret" | "plus" | "erreur" | "discret">(depart ? "pret" : "chargement");
  const demande = useRef(0);
  const premier = useRef(true);

  // « discret » : mise à jour d'une liste déjà affichée, sans rien griser.
  const charger = async (n: number, ajout: boolean, discret = false) => {
    const numero = ++demande.current;
    setEtat(ajout ? "plus" : discret ? "discret" : "chargement");
    const p = new URLSearchParams();
    if (filtres.sector) p.set("sector", filtres.sector);
    if (filtres.canton) p.set("canton", filtres.canton);
    if (filtres.langue) p.set("langue", filtres.langue);
    if (filtres.contrat) p.set("contrat", filtres.contrat);
    if (filtres.metier) p.set("metier", filtres.metier);
    if (filtres.entreprises) p.set("entreprise", filtres.entreprises);
    if (q.trim()) p.set("q", q.trim());
    if (n) { p.set("page", String(n)); p.set("total", "0"); } // total déjà connu
    try {
      const adresse = `/api/offres?${p}&site=${langueDocument()}`;
      let r = await fetch(adresse);
      // Base froide après une longue pause : la première lecture peut dépasser
      // son délai, la seconde répond tout de suite.
      if (r.status >= 500 && numero === demande.current) r = await fetch(adresse);
      if (!r.ok) throw new Error(String(r.status));
      const d = await r.json() as { offres: OffreAffichee[]; total: number | null; recherche: Compris; entreprises?: TagEntreprise[] };
      // Seule la dernière demande décide de l'affichage.
      if (numero !== demande.current) return;
      setCompris(d.recherche ?? null);
      if (d.entreprises?.length) onNoms?.(d.entreprises);
      const nTotal = d.total ?? total;
      setTotal(nTotal);
      if (discret) {
        // La liste déjà à l'écran reste en place ; seules les offres
        // fermées depuis disparaissent, les nouvelles viendront au défilement.
        const ouvertes = new Set(d.offres.map(o => o.id));
        setOffres(prec => {
          const premieres = prec.slice(0, d.offres.length);
          const garde = premieres.every(o => ouvertes.has(o.id)) ? prec : d.offres;
          memoire.set(`${cle}|${langueDocument()}`, { offres: garde, total: nTotal, page: garde === prec ? page : 0, compris: d.recherche ?? null, vu: Date.now() });
          if (garde !== prec) setPage(0);
          return garde;
        });
        setEtat("pret");
        return;
      }
      setOffres(prec => {
        const suite = ajout ? [...prec, ...d.offres.filter(o => !prec.some(x => x.id === o.id))] : d.offres;
        memoire.set(`${cle}|${langueDocument()}`, { offres: suite, total: nTotal, page: n, compris: d.recherche ?? null, vu: Date.now() });
        return suite;
      });
      setPage(n);
      setEtat("pret");
    } catch {
      if (numero === demande.current) setEtat(discret ? "pret" : "erreur");
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect
  useEffect(() => {
    // Liste reprise de la mémoire : affichée telle quelle, vérifiée en silence.
    if (premier.current && depart) { premier.current = false; void charger(0, false, true); return; }
    premier.current = false;
    void charger(0, false);
  }, [cle]);



  // La recherche est posée dans la barre des filtres : on lui remonte ce qui a été compris.
  useEffect(() => { onCompris?.(compris); }, [compris, onCompris]);
  const champ = null;

  if (etat === "erreur" && offres.length === 0) {
    return (
      <><StylesCartesOffre />{champ}
      <div style={{ textAlign: "center", padding: "80px 0", color: "var(--text-muted)" }}>
        <p style={{ fontSize: 17, fontWeight: 600, marginBottom: 14 }}>{t("offres.erreur")}</p>
        <button type="button" className="btn btn-clair" onClick={() => void charger(0, false)}>{t("offres.reessayer")}</button>
      </div>
      </>
    );
  }

  if (etat === "pret" && offres.length === 0) {
    return (
      <><StylesCartesOffre />{champ}
      <div style={{ textAlign: "center", padding: "64px 0", color: "var(--text-muted)" }}>
        <p style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>{q.trim() ? t("offres.aucunePour", { q: q.trim() }) : noms.length ? t("offres.aucuneChez", { noms: noms.join(", ") }) : t("offres.aucuneFiltres")}</p>
        <p style={{ fontSize: 14 }}>{q.trim() ? t("offres.conseilQ") : noms.length ? t("offres.conseilChez") : t("offres.conseilFiltres")}</p>
      </div>
      </>
    );
  }

  return (
    <>
      
      <StylesCartesOffre />
      {champ}

      <p aria-live="polite" style={{ fontSize: 14, color: "var(--text-muted)", margin: "0 0 14px" }}>
        {etat === "chargement" && offres.length === 0 ? t("offres.chargement") : riche(t("offres.total", { n: total }), GRAS)}
      </p>

      <div ref={grilleOffres} className="offres-grille" style={{ opacity: etat === "chargement" && offres.length > 0 ? 0.5 : 1, transition: "opacity .15s" }}>
        {etat === "chargement" && offres.length === 0
          ? Array.from({ length: 6 }, (_, i) => <div key={i} className="carte-offre img-placeholder" style={{ height: 250 }} aria-hidden="true" />)
          // Même placement que la vue Entreprises, rotation décalée d'un cran :
          // chaque annonceur passe dans les deux listes.
          : placerPubs(offres, pubsVisibles, colonnes, offres.length < total, 1).map(c => c.type === "pub"
              ? <AdSquareCard key={`pub-${c.bloc}`} ad={c.pub} onMasquee={id => setPubsVisibles(l => l.filter(p => p.id !== id))} />
              : <CarteOffre key={c.carte.id} o={c.carte} />)}
      </div>

      {offres.length > 0 && offres.length < total && (
        <div style={{ textAlign: "center", marginTop: 36 }}>
          <p style={{ fontSize: 13.5, color: "var(--text-muted)", marginBottom: 14 }}>
            {riche(t("offres.surTotal", { n: offres.length, total }), GRAS)}
          </p>
          <button type="button" className="btn btn-clair" disabled={etat === "plus"} onClick={() => void charger(page + 1, true)}>
            {etat === "plus" ? t("offres.chargementCourt") : t("offres.plus", { n: Math.min(24, total - offres.length) })}
          </button>
        </div>
      )}
    </>
  );
}
