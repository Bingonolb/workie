"use client";

import { useT, useLangue } from "@/i18n/FournisseurLangue";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { JobOfferCard } from "@/components/JobOfferCard";
import { useVerrouDefilement } from "@/lib/useVerrouDefilement";
import { nomCanton } from "@/i18n/cantons";
import { CANTONS_SAISIE, CANTON_LIECHTENSTEIN } from "@/lib/types";

const NOMS_CANTONS = new Map([...CANTONS_SAISIE, CANTON_LIECHTENSTEIN].map(c => [c.code, c.nom]));

type Offre = Parameters<typeof JobOfferCard>[0]["job"];

// Jusqu'à SEUIL offres : les cartes, comme avant. Au-delà (Rolex en a plus de
// deux cents), une liste compacte des premières, et toutes les autres dans un
// panneau avec recherche et filtres par métier et par canton.
const SEUIL = 6;
const APERCU = 4;
const PAR_TRANCHE = 60;

const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * `jobs` : les premières offres, envoyées avec la page. `total` : le nombre
 * réel. Au-delà de SEUIL, le panneau charge toutes les offres à son ouverture
 * (Coop en a près de deux mille : les mettre dans la page l'alourdissait d'un
 * mégaoctet pour chaque visiteur).
 */
export function ListeOffres({ jobs, total, companyName, companyId }: { jobs: Offre[]; total: number; companyName: string; companyId: string }) {
  const t = useT();
  const [ouvert, setOuvert] = useState(false);

  if (total <= SEUIL) {
    return <>{jobs.map(job => <JobOfferCard key={job.id} job={job} companyName={companyName} companyId={companyId} />)}</>;
  }
  return (
    <>
      <div className="jo-liste">
        {jobs.slice(0, APERCU).map(job => <JobOfferCard key={job.id} ligne job={job} companyName={companyName} companyId={companyId} />)}
      </div>
      <button type="button" className="btn btn-encre" onClick={() => setOuvert(true)} style={{ width: "100%", justifyContent: "center", minHeight: 46 }}>
        {t("fiche.voirOffres", { n: total })}
      </button>
      {ouvert && <PanneauOffres apercu={jobs} total={total} companyName={companyName} companyId={companyId} fermer={() => setOuvert(false)} />}
      <style>{STYLES}</style>
    </>
  );
}

// Offres déjà chargées, par entreprise : rouvrir le panneau ne refait pas la requête.
const memoire = new Map<string, Offre[]>();

function PanneauOffres({ apercu, total, companyName, companyId, fermer }: { apercu: Offre[]; total: number; companyName: string; companyId: string; fermer: () => void }) {
  const t = useT();
  const langue = useLangue();
  const [recherche, setRecherche] = useState("");
  const [canton, setCanton] = useState<string | null>(null);
  const [metier, setMetier] = useState<string | null>(null);
  const [jobs, setJobs] = useState<Offre[]>(() => memoire.get(companyId) ?? apercu);
  const [etat, setEtat] = useState<"charge" | "pret" | "erreur">(() => memoire.has(companyId) ? "pret" : "charge");
  useVerrouDefilement(true);

  useEffect(() => {
    if (memoire.has(companyId)) return;
    let annule = false;
    fetch(`/api/company/${companyId}/offres`)
      .then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then(({ offres }: { offres: (Offre & { created_at: string | null })[] }) => {
        if (annule) return;
        const liste = offres.map(o => ({ ...o, created_at: o.created_at ?? "" }));
        memoire.set(companyId, liste);
        setJobs(liste);
        setEtat("pret");
      })
      .catch(() => { if (!annule) setEtat("erreur"); });
    return () => { annule = true; };
  }, [companyId]);

  useEffect(() => {
    // Échap ferme le panneau, sauf si une offre est ouverte par-dessus (elle se ferme d'abord).
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".job-modal")) fermer(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [fermer]);

  // Deux façons de trier : par métier (ce que fera la personne) et par
  // canton. Elles se combinent, et chaque menu ne propose que ce qui existe
  // avec le choix de l'autre : en Valais, pas de « Droit » s'il n'y a aucune
  // offre de juriste en Valais. Les deux listes sont dans l'ordre
  // alphabétique, comme un index : on y trouve son canton sans chercher.
  const alpha = (a: Element, b: Element) => a.libelle.localeCompare(b.libelle, langue);
  const cantons = useMemo(() => {
    const n = new Map<string, number>();
    for (const j of jobs) if (j.canton && (!metier || j.metier === metier)) n.set(j.canton, (n.get(j.canton) ?? 0) + 1);
    if (canton && !n.has(canton)) n.set(canton, 0);
    return [...n.entries()]
      .map(([c, nb]) => ({ cle: c, libelle: nomCanton(c, langue, NOMS_CANTONS.get(c) ?? c), n: nb }))
      .sort(alpha);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobs, metier, canton, langue]);
  const metiers = useMemo(() => {
    const n = new Map<string, number>();
    for (const j of jobs) if (j.metier && (!canton || j.canton === canton)) n.set(j.metier, (n.get(j.metier) ?? 0) + 1);
    // « Autres métiers » toujours au bout.
    const liste = [...n.entries()].map(([m, nb]) => ({ cle: m, libelle: t(`metiers.${m}` as Parameters<typeof t>[0]), n: nb }));
    return [...liste.filter(e => e.cle !== "autres").sort(alpha), ...liste.filter(e => e.cle === "autres")];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobs, canton, t, langue]);
  // Le tri par métier n'a de sens que si l'entreprise recrute dans plusieurs
  // métiers : une boulangerie qui ne cherche que des boulangers n'en a pas besoin.
  const avecMetiers = useMemo(() => {
    const n = new Map<string, number>();
    for (const j of jobs) if (j.metier && j.metier !== "autres") n.set(j.metier, (n.get(j.metier) ?? 0) + 1);
    return [...n.values()].filter(x => x >= 2).length >= 2;
  }, [jobs]);
  // Un seul canton (Genève et Meyrin sont tous deux à Genève) : le menu ne trierait rien.
  const avecCantons = cantons.length > 1;
  // Choisir un canton où le métier choisi n'existe pas (ou l'inverse) ne doit
  // pas mener à une liste vide : le choix devenu impossible est retiré.
  const choisirCanton = (c: string | null) => {
    setCanton(c);
    if (c && metier && !jobs.some(j => j.canton === c && j.metier === metier)) setMetier(null);
  };
  const choisirMetier = (m: string | null) => {
    setMetier(m);
    if (m && canton && !jobs.some(j => j.canton === canton && j.metier === m)) setCanton(null);
  };

  // Recherche dans le titre, mais aussi dans le texte de l'annonce : « data »
  // doit trouver « Digital Analytics Specialist », dont l'annonce parle de
  // données sans que le titre le dise. Chaque mot tapé doit figurer quelque
  // part ; les offres dont le titre correspond passent devant.
  const textes = useMemo(() => new Map(jobs.map(j => [j.id, {
    titre: sansAccents(`${j.title} ${j.location ?? ""} ${j.contract_type ?? ""}`),
    corps: sansAccents([j.description, j.missions, j.requirements].filter(Boolean).join(" ")),
  }])), [jobs]);
  const visibles = useMemo(() => {
    const mots = sansAccents(recherche).split(/\s+/).filter(Boolean);
    const dansTri = jobs.filter(j => (!canton || j.canton === canton) && (!metier || j.metier === metier));
    if (!mots.length) return dansTri;
    const parTitre: Offre[] = [], parTexte: Offre[] = [];
    for (const j of dansTri) {
      const tx = textes.get(j.id)!;
      if (mots.every(m => tx.titre.includes(m))) parTitre.push(j);
      else if (mots.every(m => tx.titre.includes(m) || tx.corps.includes(m))) parTexte.push(j);
    }
    return [...parTitre, ...parTexte];
  }, [jobs, textes, recherche, canton, metier]);

  // Affichage progressif : 60 lignes, puis 60 de plus à l'approche du bas.
  // Deux mille lignes d'un coup ralentissaient le téléphone.
  const [montrees, setMontrees] = useState(PAR_TRANCHE);
  const [repere, setRepere] = useState<HTMLDivElement | null>(null);
  // Nouvelle recherche ou nouveau tri : on repart du haut de la liste.
  const cle = `${recherche}|${canton}|${metier}`;
  const filtre = Boolean(recherche.trim() || canton || metier);
  const [cleVue, setCleVue] = useState(cle);
  if (cle !== cleVue) { setCleVue(cle); setMontrees(PAR_TRANCHE); }
  useEffect(() => {
    if (!repere) return;
    const obs = new IntersectionObserver(e => { if (e[0].isIntersecting) setMontrees(n => n + PAR_TRANCHE); }, { rootMargin: "600px" });
    obs.observe(repere);
    return () => obs.disconnect();
  }, [repere]);

  return createPortal(
    <div className="jo-panneau-fond" onClick={e => { if (e.target === e.currentTarget) fermer(); }}>
      <div className="jo-panneau" role="dialog" aria-modal="true" aria-label={t("fiche.offresChez", { nom: companyName })}>
        <header className="jo-panneau-tete">
          <div>
            <p className="jo-panneau-sur">{companyName}</p>
            {/* Le chiffre suit le tri : choisir « Vente » puis « Zurich » doit se
                voir aussitôt, sans phrase de plus. */}
            <h2 className="jo-panneau-titre" aria-live="polite">
              {t("fiche.nbOffres", { n: filtre && etat === "pret" ? visibles.length : total })}
              {filtre && etat === "pret" && <span className="jo-panneau-sur-total">{t("fiche.surTotal", { n: total })}</span>}
            </h2>
          </div>
          <button type="button" className="jo-fermer" onClick={fermer} aria-label={t("fiche.fermer")}><X size={18} aria-hidden="true" /></button>
        </header>

        <label className="jo-recherche">
          <Search size={17} aria-hidden="true" />
          <input
            type="search" value={recherche} onChange={e => setRecherche(e.target.value)}
            placeholder={t("fiche.rechercherParmi", { n: total })} aria-label={t("fiche.rechercherOffre")}
          />
          {recherche && (
            <button type="button" className="jo-effacer" onClick={() => setRecherche("")} aria-label={t("fiche.effacerRecherche")}>
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </label>

        {/* Deux menus, une ligne : « Tous les métiers », « Tous les cantons ».
            Le choix s'affiche à la place du libellé ; la liste complète,
            avec le nombre d'offres, ne s'ouvre que sur demande. */}
        {/* Pendant le chargement, la rangée est déjà là, ses deux boutons
            au repos : rien ne surgit ni ne pousse la liste quand les offres
            arrivent. Elle ne disparaît que si aucun tri n'a de sens. */}
        {etat === "charge" ? (
          <div className="jo-choix" aria-hidden="true">
            <span className="jo-menu-bouton attente">{t("fiche.tousMetiers")}<ChevronDown size={15} className="jo-menu-chevron" /></span>
            <span className="jo-menu-bouton attente">{t("fiche.tousCantons")}<ChevronDown size={15} className="jo-menu-chevron" /></span>
          </div>
        ) : (avecMetiers || avecCantons) && (
          <div className="jo-choix">
            {avecMetiers && (
              <MenuFiltre
                tous={t("fiche.tousMetiers")} elements={metiers} actif={metier} choisir={choisirMetier}
              />
            )}
            {avecCantons && (
              <MenuFiltre
                tous={t("fiche.tousCantons")} elements={cantons} actif={canton} choisir={choisirCanton} droite={avecMetiers}
              />
            )}
          </div>
        )}

        <div className="jo-panneau-liste" aria-busy={etat === "charge"}>
          {etat === "charge" && <p className="jo-etat">{t("fiche.chargementOffres", { n: total })}</p>}
          {etat === "erreur" && <p className="jo-etat">{t("fiche.erreurOffres")}</p>}
          {visibles.length ? (
            <div className="jo-liste">
              {visibles.slice(0, montrees).map(job => <JobOfferCard key={job.id} ligne job={job} companyName={companyName} companyId={companyId} />)}
              {montrees < visibles.length && <div ref={setRepere} style={{ height: 1 }} aria-hidden="true" />}
            </div>
          ) : etat !== "charge" && (
            <p className="jo-vide">{t("fiche.aucuneOffre")}</p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

type Element = { cle: string; libelle: string; n?: number };

/**
 * Un filtre en menu déroulant : un bouton calme qui dit ce qui est choisi
 * (« Tous les métiers », ou « Vente »), et la liste complète, avec le
 * nombre d'offres, seulement quand on la demande. Rien qui défile ni ne
 * clignote en permanence au-dessus des offres.
 */
function MenuFiltre({ tous, elements, actif, choisir, droite = false }: {
  tous: string; elements: Element[]; actif: string | null; choisir: (v: string | null) => void; droite?: boolean;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [cadre, setCadre] = useState<HTMLDivElement | null>(null);
  const libelleActif = elements.find(e => e.cle === actif)?.libelle ?? actif;

  useEffect(() => {
    if (!ouvert || !cadre) return;
    const dehors = (e: PointerEvent) => { if (!cadre.contains(e.target as Node)) setOuvert(false); };
    // Échap ferme le menu seulement, pas le panneau des offres derrière.
    const touche = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOuvert(false); } };
    document.addEventListener("pointerdown", dehors);
    document.addEventListener("keydown", touche, true);
    cadre.querySelector<HTMLElement>("[aria-selected=\"true\"]")?.scrollIntoView({ block: "nearest" });
    return () => { document.removeEventListener("pointerdown", dehors); document.removeEventListener("keydown", touche, true); };
  }, [ouvert, cadre]);

  const prendre = (v: string | null) => { choisir(v); setOuvert(false); };
  // Sur téléphone, un doigt qui fait défiler la liste ne choisit rien : seul
  // un vrai toucher, sans glisser, compte. Le navigateur laisse parfois
  // passer un clic après un léger glissé ; on l'écarte ici.
  const depart = useRef<{ x: number; y: number; haut: number } | null>(null);
  const noter = (e: React.PointerEvent) => {
    depart.current = { x: e.clientX, y: e.clientY, haut: e.currentTarget.parentElement?.scrollTop ?? 0 };
  };
  const toucherFranc = (e: React.MouseEvent) => {
    const d = depart.current;
    if (!d) return true;
    const glisse = Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8;
    const defile = Math.abs((e.currentTarget.parentElement?.scrollTop ?? 0) - d.haut) > 2;
    return !glisse && !defile;
  };
  return (
    <div className="jo-menu-cadre" ref={setCadre}>
      <button
        type="button" className={`jo-menu-bouton${actif ? " choisi" : ""}`}
        aria-haspopup="listbox" aria-expanded={ouvert} onClick={() => setOuvert(o => !o)}
      >
        <span className="jo-menu-libelle">{libelleActif ?? tous}</span>
        <ChevronDown size={15} aria-hidden="true" className="jo-menu-chevron" />
      </button>
      {ouvert && (
        <div className={`jo-menu${droite ? " a-droite" : ""}`} role="listbox" aria-label={tous}>
          {[{ cle: null as string | null, libelle: tous, n: undefined as number | undefined }, ...elements].map(e => (
            <button key={e.cle ?? ""} type="button" role="option" aria-selected={actif === e.cle}
              onPointerDown={noter} onClick={ev => { if (toucherFranc(ev)) prendre(e.cle); }}>
              <span className="jo-menu-coche" aria-hidden="true">{actif === e.cle && <Check size={15} />}</span>
              <span className="jo-menu-texte">{e.libelle}</span>
              {e.n !== undefined && <span className="jo-n">{e.n}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const STYLES = `
  .jo-liste { display: flex; flex-direction: column; margin-bottom: 14px; }
  .jo-ligne {
    display: flex; align-items: center; gap: 12px; width: 100%; text-align: left;
    background: none; border: none; border-bottom: 1px solid var(--border); padding: 13px 2px;
    cursor: pointer; color: var(--text); font-family: inherit;
  }
  .jo-liste > .jo-ligne:last-child { border-bottom: none; }
  .jo-ligne:hover .jo-ligne-titre { color: var(--brand); }
  .jo-ligne:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; border-radius: 6px; }
  .jo-ligne-texte { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .jo-ligne-titre { font-size: 14px; font-weight: 650; line-height: 1.35; transition: color .15s; }
  .jo-ligne-meta { font-size: 12.5px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .jo-ligne-fleche { color: var(--text-muted); flex-shrink: 0; }

  .jo-panneau-fond {
    position: fixed; inset: 0; z-index: 10150; background: rgba(0,0,0,.55);
    backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
    display: flex; align-items: center; justify-content: center; padding: 24px;
    animation: joFondu .18s ease;
  }
  .jo-panneau {
    background: var(--surface); border: 1px solid var(--border2); border-radius: 20px;
    width: 100%; max-width: 620px; height: min(780px, 88vh);
    display: flex; flex-direction: column; overflow: hidden;
    box-shadow: 0 24px 80px rgba(0,0,0,.45);
  }
  .jo-panneau-tete { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding: 22px 24px 14px; }
  .jo-panneau-sur { font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--text-muted); margin: 0 0 4px; }
  .jo-panneau-titre { font-size: 22px; font-weight: 850; letter-spacing: -.02em; margin: 0; color: var(--text); }
  .jo-panneau-sur-total { margin-left: 8px; font-size: 14px; font-weight: 550; letter-spacing: 0; color: var(--text-muted); }
  .jo-fermer {
    width: 40px; height: 40px; border-radius: 50%; flex-shrink: 0; display: flex; align-items: center; justify-content: center;
    background: var(--surface2); border: 1px solid var(--border2); color: var(--text-muted); cursor: pointer;
  }
  .jo-recherche {
    display: flex; align-items: center; gap: 10px; margin: 0 24px 12px; padding: 0 14px; height: 46px;
    background: var(--surface2); border: 1px solid var(--border2); border-radius: 12px; color: var(--text-muted);
  }
  .jo-recherche:focus-within { border-color: var(--brand); }
  /* Un seul cadre : celui de l'étiquette. Le champ lui-même n'a ni fond, ni
     bord, ni halo (les règles globales des champs en posaient un second,
     arrondi, à l'intérieur), ni la croix bleue du navigateur. */
  .jo-recherche input {
    flex: 1; min-width: 0; height: 100%; padding: 0; color: var(--text); font-size: 15px; font-family: inherit;
    border: none !important; outline: none !important; box-shadow: none !important; background: none !important;
    border-radius: 0; -webkit-appearance: none; appearance: none;
  }
  /* Même spécificité que la règle globale des champs en focus, plus la classe. */
  .jo-recherche input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):focus { box-shadow: none !important; border: none !important; }
  .jo-recherche input::-webkit-search-cancel-button, .jo-recherche input::-webkit-search-decoration { -webkit-appearance: none; display: none; }
  .jo-effacer {
    flex-shrink: 0; width: 24px; height: 24px; border-radius: 50%; border: none; cursor: pointer;
    display: flex; align-items: center; justify-content: center;
    background: color-mix(in srgb, var(--text) 12%, transparent); color: var(--text);
  }
  .jo-effacer:hover { background: color-mix(in srgb, var(--text) 20%, transparent); }
  /* Filtres : deux menus sur une ligne. */
  .jo-choix { display: flex; gap: 8px; padding: 0 24px 14px; min-height: 52px; box-sizing: border-box; }
  .jo-menu-bouton.attente { opacity: .45; cursor: default; pointer-events: none; }
  .jo-menu-cadre { position: relative; min-width: 0; }
  .jo-menu-bouton {
    display: flex; align-items: center; gap: 6px; max-width: 100%; height: 38px; padding: 0 12px 0 14px;
    border-radius: 999px; border: 1px solid var(--border2); background: var(--surface); color: var(--text);
    font-family: inherit; font-size: 13.5px; font-weight: 600; cursor: pointer; transition: border-color .15s, background .15s;
  }
  .jo-menu-bouton { -webkit-tap-highlight-color: transparent; }
  .jo-menu-bouton:hover { border-color: color-mix(in srgb, var(--text) 30%, transparent); }
  .jo-menu-bouton[aria-expanded="true"] { border-color: var(--text); }
  .jo-menu-bouton.choisi { background: var(--encre); border-color: var(--encre); color: var(--encre-texte); }
  .jo-menu-bouton:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
  .jo-menu-libelle { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .jo-menu-chevron { flex-shrink: 0; opacity: .55; transition: transform .15s; }
  .jo-menu-bouton[aria-expanded="true"] .jo-menu-chevron { transform: rotate(180deg); }
  .jo-menu {
    position: absolute; top: calc(100% + 6px); left: 0; z-index: 5; width: max-content; min-width: 220px; max-width: min(300px, calc(100vw - 40px));
    max-height: min(340px, 55vh); overflow-y: auto; overscroll-behavior: contain; padding: 6px;
    background: var(--surface); border: 1px solid var(--border2); border-radius: 14px; box-shadow: 0 12px 40px rgba(0,0,0,.18);
    transform-origin: top left; animation: joMenu .16s cubic-bezier(.2,.8,.2,1);
  }
  .jo-menu.a-droite { left: auto; right: 0; transform-origin: top right; }
  .jo-menu button {
    display: flex; align-items: center; gap: 8px; width: 100%; min-height: 40px; padding: 0 10px 0 6px; border: none; border-radius: 9px;
    background: none; color: var(--text); font-family: inherit; font-size: 14px; font-weight: 500; text-align: left; cursor: pointer;
  }
  /* Pas de surbrillance au toucher : sur téléphone, un doigt qui frôle une
     ligne en faisant défiler la teintait, comme si elle était choisie. Le
     survol ne s'affiche qu'avec une souris, le focus qu'au clavier. */
  .jo-menu button { -webkit-tap-highlight-color: transparent; touch-action: pan-y; }
  .jo-menu button:focus { outline: none; }
  .jo-menu button:focus-visible { background: var(--surface2); }
  @media (hover: hover) and (pointer: fine) { .jo-menu button:hover { background: var(--surface2); } }
  .jo-menu button[aria-selected="true"] { font-weight: 650; }
  .jo-menu-coche { width: 18px; flex-shrink: 0; display: flex; justify-content: center; color: var(--text); }
  .jo-menu-texte { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* Nombre d'offres, discret. */
  .jo-n { margin-left: 10px; font-size: 13px; font-weight: 500; font-variant-numeric: tabular-nums; color: var(--text-muted); }
  @keyframes joMenu { from { opacity: 0; transform: translateY(-2px) scale(.97) } to { opacity: 1; transform: none } }
  @media (prefers-reduced-motion: reduce) { .jo-menu { animation: none; } .jo-menu-chevron { transition: none; } }
  .jo-panneau-liste { flex: 1; overflow-y: auto; overscroll-behavior: contain; padding: 0 24px 24px; border-top: 1px solid var(--border); }
  .jo-panneau-liste .jo-liste { margin-bottom: 0; }
  .jo-etat { font-size: 13.5px; color: var(--text-muted); padding: 12px 0 4px; margin: 0; }
  .jo-vide { font-size: 15px; color: var(--text-muted); text-align: center; padding: 48px 12px; margin: 0; }
  @keyframes joFondu { from { opacity: 0 } to { opacity: 1 } }

  @media (max-width: 640px) {
    .jo-ligne-titre { font-size: 15.5px; }
    .jo-ligne-meta { font-size: 13px; }
    .jo-panneau-fond { padding: 0; align-items: stretch; }
    .jo-panneau { max-width: none; height: 100%; height: 100dvh; border-radius: 0; border: none; padding-top: env(safe-area-inset-top); }
    .jo-panneau-tete { padding: 18px 20px 12px; }
    .jo-recherche { margin: 0 20px 12px; }
    .jo-recherche input { font-size: 16px; }
    .jo-choix { padding: 0 20px 14px; }
    .jo-menu button { min-height: 44px; font-size: 15px; }
    .jo-panneau-liste { padding: 0 20px calc(24px + env(safe-area-inset-bottom)); }
    .jo-fermer { width: 44px; height: 44px; }
  }
`;
