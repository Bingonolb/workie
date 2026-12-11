"use client";

import { useT, useLangue } from "@/i18n/FournisseurLangue";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Search, X } from "lucide-react";
import { JobOfferCard } from "@/components/JobOfferCard";
import { useVerrouDefilement } from "@/lib/useVerrouDefilement";

type Offre = Parameters<typeof JobOfferCard>[0]["job"];

// Jusqu'à SEUIL offres : les cartes, comme avant. Au-delà (Rolex en a plus de
// deux cents), une liste compacte des premières, et toutes les autres dans un
// panneau avec recherche et filtre par ville, comme sur les sites d'emploi.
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
  const [recherche, setRecherche] = useState("");
  const [ville, setVille] = useState<string | null>(null);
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

  // Deux façons de trier, comme sur les grands sites d'emploi : par métier
  // (ce que fera la personne) et par ville. Elles se combinent, et chaque
  // rangée ne propose que ce qui existe avec le choix de l'autre : à Berne,
  // pas de pastille « Droit » s'il n'y a aucune offre de juriste à Berne.
  const villes = useMemo(() => {
    const n = new Map<string, number>();
    for (const j of jobs) if (j.location && (!metier || j.metier === metier)) n.set(j.location, (n.get(j.location) ?? 0) + 1);
    const liste = [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([v, nb]) => ({ cle: v, libelle: v, n: nb }));
    if (ville && !liste.some(v => v.cle === ville)) liste.unshift({ cle: ville, libelle: ville, n: n.get(ville) ?? 0 });
    return liste;
  }, [jobs, metier, ville]);
  const metiers = useMemo(() => {
    const n = new Map<string, number>();
    for (const j of jobs) if (j.metier && (!ville || j.location === ville)) n.set(j.metier, (n.get(j.metier) ?? 0) + 1);
    // Les plus fournis d'abord ; « Autres métiers » toujours au bout.
    return [...n.entries()]
      .sort((a, b) => (a[0] === "autres" ? 1 : 0) - (b[0] === "autres" ? 1 : 0) || b[1] - a[1])
      .map(([m, nb]) => ({ cle: m, libelle: t(`metiers.${m}` as Parameters<typeof t>[0]), n: nb }));
  }, [jobs, ville, t]);
  // Le tri par métier n'a de sens que si l'entreprise recrute dans plusieurs
  // métiers : une boulangerie qui ne cherche que des boulangers n'en a pas besoin.
  const avecMetiers = useMemo(() => {
    const n = new Map<string, number>();
    for (const j of jobs) if (j.metier && j.metier !== "autres") n.set(j.metier, (n.get(j.metier) ?? 0) + 1);
    return [...n.values()].filter(x => x >= 2).length >= 2;
  }, [jobs]);
  const avecVilles = villes.length > 1;
  const [onglet, setOnglet] = useState<"metiers" | "villes">("metiers");
  const vue = avecMetiers && (onglet === "metiers" || !avecVilles) ? "metiers" : avecVilles ? "villes" : null;
  // Choisir une ville où le métier choisi n'existe pas (ou l'inverse) ne doit
  // pas mener à une liste vide : le choix devenu impossible est retiré.
  const choisirVille = (v: string | null) => {
    setVille(v);
    if (v && metier && !jobs.some(j => j.location === v && j.metier === metier)) setMetier(null);
  };
  const choisirMetier = (m: string | null) => {
    setMetier(m);
    if (m && ville && !jobs.some(j => j.location === ville && j.metier === m)) setVille(null);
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
    const dansVille = jobs.filter(j => (!ville || j.location === ville) && (!metier || j.metier === metier));
    if (!mots.length) return dansVille;
    const parTitre: Offre[] = [], parTexte: Offre[] = [];
    for (const j of dansVille) {
      const tx = textes.get(j.id)!;
      if (mots.every(m => tx.titre.includes(m))) parTitre.push(j);
      else if (mots.every(m => tx.titre.includes(m) || tx.corps.includes(m))) parTexte.push(j);
    }
    return [...parTitre, ...parTexte];
  }, [jobs, textes, recherche, ville, metier]);

  // Affichage progressif : 60 lignes, puis 60 de plus à l'approche du bas.
  // Deux mille lignes d'un coup ralentissaient le téléphone.
  const [montrees, setMontrees] = useState(PAR_TRANCHE);
  const [repere, setRepere] = useState<HTMLDivElement | null>(null);
  // Nouvelle recherche ou nouvelle ville : on repart du haut de la liste.
  const cle = `${recherche}|${ville}|${metier}`;
  const filtre = Boolean(recherche.trim() || ville || metier);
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

        {avecMetiers && avecVilles && (
          <div className="jo-onglets" role="tablist" aria-label={t("fiche.trierPar")}>
            {(["metiers", "villes"] as const).map(o => {
              // L'onglet caché rappelle ce qui y est choisi : « Villes · Bern ».
              const choix = o === "metiers" ? (metier ? t(`metiers.${metier}` as Parameters<typeof t>[0]) : null) : ville;
              return (
                <button key={o} type="button" role="tab" aria-selected={vue === o} onClick={() => setOnglet(o)}>
                  {t(o === "metiers" ? "fiche.parMetier" : "fiche.parVille")}
                  {choix && vue !== o && <span className="jo-onglet-choix">{choix}</span>}
                </button>
              );
            })}
          </div>
        )}
        {vue === "metiers" && (
          <BandeFiltres
            key="metiers" elements={metiers} actif={metier} choisir={choisirMetier}
            tous={t("fiche.tous")} aria={t("fiche.filtrerMetier")} voirTout={t("fiche.voirTousMetiers")} plus={n => t("fiche.plusMetiers", { n })}
          />
        )}
        {vue === "villes" && (
          <BandeFiltres
            key="villes" elements={villes} actif={ville} choisir={choisirVille}
            tous={t("fiche.toutes")} aria={t("fiche.filtrerVille")} voirTout={t("fiche.voirToutesVilles")} plus={n => t("fiche.plusVilles", { n })}
          />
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
 * Rangée de pastilles (métiers ou villes) qui défile de gauche à droite.
 *
 * Tout le monde ne devine pas qu'une rangée coupée au bord se fait défiler.
 * Deux indices, sans flèches posées par-dessus :
 *  - le bord se fond du côté où il reste des villes ;
 *  - au bout, une pastille « +3 villes » déplie toutes les villes sur
 *    plusieurs lignes : on y accède d'un clic, sans savoir défiler.
 * À la souris, la rangée se fait aussi glisser au clic maintenu et suit la
 * molette ; au doigt, elle se balaie.
 */
function BandeFiltres({ elements, actif: ville, choisir: setVille, tous, aria, voirTout, plus }: {
  elements: Element[]; actif: string | null; choisir: (v: string | null) => void;
  tous: string; aria: string; voirTout: string; plus: (n: number) => string;
}) {
  const t = useT();
  const [bande, setBande] = useState<HTMLDivElement | null>(null);
  const [bords, setBords] = useState({ gauche: false, droite: false, caches: 0 });
  const [glisse, setGlisse] = useState(false);
  const [deplie, setDeplie] = useState(false);

  useEffect(() => {
    if (!bande || deplie) return;
    const mesurer = () => {
      const fin = bande.scrollLeft + bande.clientWidth;
      const gauche = bande.scrollLeft > 2;
      const droite = fin < bande.scrollWidth - 2;
      // Villes qui ne sont pas entièrement visibles à droite.
      const caches = droite ? [...bande.querySelectorAll<HTMLElement>("[data-ville]")].filter(b => b.offsetLeft + b.offsetWidth > fin - 1).length : 0;
      setBords(b => (b.gauche === gauche && b.droite === droite && b.caches === caches ? b : { gauche, droite, caches }));
    };
    // Molette verticale → défilement horizontal, tant que la rangée peut avancer ;
    // au bout, la molette rend la main à la liste.
    const molette = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const max = bande.scrollWidth - bande.clientWidth;
      if (max <= 0 || (e.deltaY < 0 && bande.scrollLeft <= 0) || (e.deltaY > 0 && bande.scrollLeft >= max - 1)) return;
      e.preventDefault();
      bande.scrollLeft += e.deltaY;
    };
    // Glisser à la souris. Un clic qui a fait glisser la rangée ne choisit pas
    // de ville : sans cela, lâcher sur une pastille la sélectionnerait.
    let depart: { x: number; gauche: number } | null = null;
    let aGlisse = false;
    const presser = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || bande.scrollWidth <= bande.clientWidth) return;
      depart = { x: e.clientX, gauche: bande.scrollLeft };
      aGlisse = false;
    };
    const bouger = (e: PointerEvent) => {
      if (!depart) return;
      const dx = e.clientX - depart.x;
      if (!aGlisse && Math.abs(dx) < 5) return;
      if (!aGlisse) { aGlisse = true; setGlisse(true); bande.setPointerCapture(e.pointerId); }
      bande.scrollLeft = depart.gauche - dx;
    };
    const lacher = () => { depart = null; setGlisse(false); };
    const clic = (e: MouseEvent) => { if (aGlisse) { e.stopPropagation(); e.preventDefault(); aGlisse = false; } };

    mesurer();
    bande.addEventListener("scroll", mesurer, { passive: true });
    bande.addEventListener("wheel", molette, { passive: false });
    bande.addEventListener("pointerdown", presser);
    bande.addEventListener("pointermove", bouger);
    bande.addEventListener("pointerup", lacher);
    bande.addEventListener("pointercancel", lacher);
    bande.addEventListener("click", clic, true);
    const obs = new ResizeObserver(mesurer);
    obs.observe(bande);
    return () => {
      bande.removeEventListener("scroll", mesurer);
      bande.removeEventListener("wheel", molette);
      bande.removeEventListener("pointerdown", presser);
      bande.removeEventListener("pointermove", bouger);
      bande.removeEventListener("pointerup", lacher);
      bande.removeEventListener("pointercancel", lacher);
      bande.removeEventListener("click", clic, true);
      obs.disconnect();
    };
  }, [bande, elements, deplie]);

  // Choisir une ville referme la liste dépliée : elle ne doit pas rester
  // entre l'utilisateur et les offres. La ville choisie est alors amenée
  // dans la partie visible de la rangée.
  const choisir = (v: string | null) => { setVille(v); setDeplie(false); };
  useEffect(() => {
    if (!bande || deplie) return;
    const actif = bande.querySelector<HTMLElement>("button.actif");
    if (!actif) return;
    const marge = 48;
    if (actif.offsetLeft < bande.scrollLeft + marge) bande.scrollTo({ left: Math.max(0, actif.offsetLeft - marge), behavior: "smooth" });
    else if (actif.offsetLeft + actif.offsetWidth > bande.scrollLeft + bande.clientWidth - 210) bande.scrollTo({ left: actif.offsetLeft + actif.offsetWidth - bande.clientWidth + 210, behavior: "smooth" });
  }, [bande, deplie, ville]);

  const montrerSuite = bords.caches > 0 && !deplie;
  return (
    <div className="jo-villes-cadre">
      <div
        ref={setBande}
        className={deplie ? "jo-villes deplie" : `jo-villes${bords.gauche ? " a-gauche" : ""}${montrerSuite ? " a-suite" : bords.droite ? " a-droite" : ""}${glisse ? " glisse" : ""}`}
        role="group" aria-label={aria}
      >
        <button type="button" aria-pressed={!ville} className={!ville ? "actif" : ""} onClick={() => choisir(null)}>{tous}</button>
        {elements.map(({ cle: v, libelle, n }) => (
          <button key={v} type="button" data-ville="" aria-pressed={ville === v} className={ville === v ? "actif" : ""} onClick={() => choisir(ville === v ? null : v)}>
            {libelle}{n !== undefined && <span className="jo-n">{n}</span>}
          </button>
        ))}
        {deplie && (
          <button type="button" className="jo-villes-plus" onClick={() => setDeplie(false)}>{t("fiche.reduireVilles")}</button>
        )}
      </div>
      {montrerSuite && (
        <button type="button" className="jo-villes-plus jo-villes-suite" onClick={() => setDeplie(true)} aria-label={voirTout}>
          {plus(bords.caches)}
        </button>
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
  .jo-villes { display: flex; gap: 8px; overflow-x: auto; padding: 0 24px 12px; scrollbar-width: none; }
  .jo-villes::-webkit-scrollbar { display: none; }
  .jo-villes button {
    flex-shrink: 0; height: 34px; padding: 0 14px; border-radius: 999px; font-size: 13px; font-weight: 600; font-family: inherit;
    background: var(--surface2); border: 1px solid var(--border2); color: var(--text); cursor: pointer; white-space: nowrap;
  }
  .jo-villes button.actif { background: var(--encre); border-color: var(--encre); color: var(--encre-texte); }
  /* Nombre d'offres, discret : il renseigne sans faire une pastille de plus. */
  .jo-n { margin-left: 7px; font-weight: 500; font-variant-numeric: tabular-nums; color: var(--text-muted); }
  .jo-villes button.actif .jo-n { color: inherit; opacity: .7; }
  /* Métiers | Villes : un seul interrupteur, une seule rangée visible à la fois. */
  .jo-onglets {
    display: flex; gap: 2px; padding: 3px; margin: 0 24px 10px; width: fit-content; max-width: calc(100% - 48px);
    background: var(--surface2); border: 1px solid var(--border2); border-radius: 999px;
  }
  .jo-onglets button {
    display: flex; align-items: center; gap: 6px; min-width: 0; height: 32px; padding: 0 14px; border-radius: 999px;
    border: none; background: none; cursor: pointer; font-family: inherit; font-size: 13px; font-weight: 650;
    color: var(--text-muted); white-space: nowrap; transition: background .15s, color .15s;
  }
  .jo-onglets button[aria-selected="true"] { background: var(--surface); color: var(--text); box-shadow: 0 1px 3px rgba(0,0,0,.12); }
  .jo-onglets button:focus-visible { outline: 2px solid var(--brand); outline-offset: 1px; }
  .jo-onglet-choix { min-width: 0; max-width: 120px; overflow: hidden; text-overflow: ellipsis; font-weight: 600; color: var(--text); }
  .jo-onglet-choix::before { content: "· "; color: var(--text-muted); }
  /* Le bord se fond là où il reste des villes : l'indice que la rangée continue. */
  @property --fondu-g { syntax: "<length>"; inherits: false; initial-value: 0px; }
  @property --fondu-d { syntax: "<length>"; inherits: false; initial-value: 0px; }
  .jo-villes-cadre { position: relative; }
  .jo-villes { position: relative; --fondu-g: 0px; --fondu-d: 0px; transition: --fondu-g .2s, --fondu-d .2s;
    -webkit-mask-image: linear-gradient(to right, transparent 0, #000 var(--fondu-g), #000 calc(100% - var(--fondu-d)), transparent 100%);
    mask-image: linear-gradient(to right, transparent 0, #000 var(--fondu-g), #000 calc(100% - var(--fondu-d)), transparent 100%); }
  .jo-villes.a-gauche { --fondu-g: 56px; }
  .jo-villes.a-droite { --fondu-d: 56px; }
  /* Avec la pastille « +3 villes » posée au bout, le fondu s'arrête juste avant elle. */
  .jo-villes.a-suite {
    -webkit-mask-image: linear-gradient(to right, transparent 0, #000 var(--fondu-g), #000 calc(100% - 200px), transparent calc(100% - 140px));
    mask-image: linear-gradient(to right, transparent 0, #000 var(--fondu-g), #000 calc(100% - 200px), transparent calc(100% - 140px));
  }
  .jo-villes.deplie { flex-wrap: wrap; overflow: visible; -webkit-mask-image: none; mask-image: none; }
  .jo-villes button:focus-visible { outline-offset: 2px; border-radius: 999px; }
  .jo-villes-plus {
    flex-shrink: 0; height: 34px; padding: 0 14px; border-radius: 999px; font-size: 13px; font-weight: 650; font-family: inherit;
    white-space: nowrap; cursor: pointer;
    background: var(--surface); color: var(--text); border: 1px dashed color-mix(in srgb, var(--text) 35%, transparent);
  }
  .jo-villes-plus:hover { border-style: solid; background: var(--surface2); }
  .jo-villes-suite { position: absolute; top: 0; right: 24px; }
  @media (hover: hover) and (pointer: fine) {
    .jo-villes.a-gauche, .jo-villes.a-droite, .jo-villes.a-suite { cursor: grab; }
    .jo-villes.glisse { cursor: grabbing; user-select: none; }
    .jo-villes.glisse button { cursor: grabbing; pointer-events: none; }
  }
  @media (max-width: 640px) { .jo-villes-suite { right: 20px; } }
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
    .jo-villes { padding: 0 20px 12px; }
    .jo-onglets { margin: 0 20px 10px; max-width: calc(100% - 40px); }
    .jo-onglets button { height: 36px; }
    .jo-panneau-liste { padding: 0 20px calc(24px + env(safe-area-inset-bottom)); }
    .jo-fermer { width: 44px; height: 44px; }
  }
`;
