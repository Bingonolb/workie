"use client";

import { useEffect, useRef, useState } from "react";
import { ChampRechercheOffres, type Compris } from "./ChampRechercheOffres";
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

type Filtres = { sector: string; canton: string; langue: string; contrat: string };


export function ListeOffresExplore({ filtres, q, onQ, pubs = [] }: { filtres: Filtres; q: string; onQ: (q: string) => void; pubs?: PublicAdCampaign[] }) {
  // Ce qui est tapé s'affiche aussitôt ; la recherche part après une courte
  // pause dans la frappe, pas à chaque lettre.
  const t = useT();
  const grilleOffres = useRef<HTMLDivElement>(null);
  const colonnes = useColonnes(grilleOffres);
  // Même règle que la vue Entreprises : plafond appliqué avant le placement.
  const [pubsVisibles, setPubsVisibles] = useState<PublicAdCampaign[]>([]);
  useEffect(() => { setPubsVisibles(pubsDisponibles(pubs)); }, [pubs]);
  const [compris, setCompris] = useState<Compris>(null);
  const [offres, setOffres] = useState<OffreAffichee[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [etat, setEtat] = useState<"chargement" | "pret" | "plus" | "erreur">("chargement");
  const demande = useRef(0);
  const cle = `${filtres.sector}|${filtres.canton}|${filtres.langue}|${filtres.contrat}|${q.trim()}`;

  const charger = async (n: number, ajout: boolean) => {
    const numero = ++demande.current;
    setEtat(ajout ? "plus" : "chargement");
    const p = new URLSearchParams();
    if (filtres.sector) p.set("sector", filtres.sector);
    if (filtres.canton) p.set("canton", filtres.canton);
    if (filtres.langue) p.set("langue", filtres.langue);
    if (filtres.contrat) p.set("contrat", filtres.contrat);
    if (q.trim()) p.set("q", q.trim());
    if (n) p.set("page", String(n));
    try {
      const r = await fetch(`/api/offres?${p}&site=${langueDocument()}`);
      if (!r.ok) throw new Error(String(r.status));
      const d = await r.json() as { offres: OffreAffichee[]; total: number; recherche: Compris };
      // Seule la dernière demande décide de l'affichage.
      if (numero !== demande.current) return;
      setCompris(d.recherche ?? null);
      setOffres(prec => ajout ? [...prec, ...d.offres.filter(o => !prec.some(x => x.id === o.id))] : d.offres);
      setTotal(d.total);
      setPage(n);
      setEtat("pret");
    } catch {
      if (numero === demande.current) setEtat("erreur");
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect
  useEffect(() => { void charger(0, false); }, [cle]);



  const champ = <ChampRechercheOffres q={q} onQ={onQ} compris={compris} />;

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
        <p style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>{q.trim() ? t("offres.aucunePour", { q: q.trim() }) : t("offres.aucuneFiltres")}</p>
        <p style={{ fontSize: 14 }}>{q.trim() ? t("offres.conseilQ") : t("offres.conseilFiltres")}</p>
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
