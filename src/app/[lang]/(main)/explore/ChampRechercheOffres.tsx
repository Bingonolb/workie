"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Briefcase, Search, X } from "lucide-react";
import { useT, useLangue } from "@/i18n/FournisseurLangue";
import { nomVille } from "@/i18n/lieux";
import { nomSecteur } from "@/i18n/secteurs";
import { urlFiche } from "@/lib/urlFiche";
import { ajouterRecente, lireRecentes, viderRecentes, type EntrepriseRecente } from "@/lib/recherchesRecentes";

export type Compris = { equivalences: { mot: string; corrige?: string; traduit: boolean }[]; compris: string[] } | null;
/** Une entreprise posée en tag dans la recherche d'offres (« #Rolex »). */
export type TagEntreprise = { slug: string; name: string };
/** Au-delà, l'adresse devient illisible ; la route applique la même limite. */
export const MAX_TAGS = 10;

type Entreprise = { id: string; slug: string | null; name: string; city: string; sector: string };

const normaliser = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Réponses déjà reçues pendant la visite : retaper un nom ne refait pas la requête.
const memoire = new Map<string, Entreprise[]>();

async function chercherEntreprises(terme: string, signal: AbortSignal): Promise<Entreprise[]> {
  const cle = normaliser(terme);
  if (!cle) return [];
  const connu = memoire.get(cle);
  if (connu) return connu;
  const r = await fetch(`/api/companies/search?q=${encodeURIComponent(terme)}`, { signal });
  if (!r.ok) throw new Error(String(r.status));
  const liste = ((await r.json()).companies ?? []) as Entreprise[];
  memoire.set(cle, liste);
  return liste;
}

type Props = {
  /** Vue Entreprises : on ouvre une fiche. Vue Offres : on filtre la liste. */
  mode?: "entreprises" | "offres";
  q: string;
  onQ: (q: string) => void;
  compris?: Compris;
  tags?: TagEntreprise[];
  onTags?: (tags: TagEntreprise[]) => void;
};

/**
 * La recherche d'Explorer, la seule du site.
 *
 * Vue Entreprises : taper un nom, choisir, la fiche s'ouvre ; un métier tapé
 * là mène aux offres. Vue Offres : un poste filtre la liste, et le nom d'une
 * entreprise se pose en tag (« #Rolex ») dans le champ. Plusieurs tags
 * s'additionnent, et se combinent avec un poste.
 */
export function ChampRechercheOffres({ mode = "offres", q, onQ, compris = null, tags = [], onTags }: Props) {
  const t = useT();
  const langue = useLangue();
  const router = useRouter();
  const offres = mode === "offres";
  const [saisie, setSaisie] = useState(q);
  // Recherche changée d'ailleurs (adresse, métier proposé) : le champ la reprend.
  // Sans cela, la frappe d'avant revenait 350 ms plus tard et écrasait la
  // nouvelle recherche.
  const [qPrecedent, setQPrecedent] = useState(q);
  if (q !== qPrecedent) {
    setQPrecedent(q);
    setSaisie(q);
  }
  const [ouvert, setOuvert] = useState(false);
  const [mots, setMots] = useState<{ mot: string; n: number }[]>([]);
  // `terme` : la partie de la saisie qui a donné ces entreprises, retirée du
  // champ quand l'une d'elles devient un tag (« vendeur rolex » garde « vendeur »).
  const [trouvees, setTrouvees] = useState<{ pour: string; terme: string; liste: Entreprise[] }>({ pour: "", terme: "", liste: [] });
  const [enAttente, setEnAttente] = useState("");
  const [recentes, setRecentes] = useState<EntrepriseRecente[]>([]);
  const boite = useRef<HTMLDivElement>(null);
  const champ = useRef<HTMLInputElement>(null);

  const texte = saisie.trim();
  // « #rol » : la personne veut une entreprise, pas un poste.
  const diese = offres && texte.includes("#");
  const dernier = saisie.split(/\s+/).at(-1) ?? "";

  useEffect(() => {
    if (!offres || diese || dernier.length < 2) return;
    const c = new AbortController();
    const m = setTimeout(() => {
      fetch(`/api/offres/suggestions?q=${encodeURIComponent(dernier)}`, { signal: c.signal })
        .then(r => r.json()).then(d => setMots(d.mots ?? [])).catch(() => {});
    }, 120);
    return () => { clearTimeout(m); c.abort(); };
  }, [dernier, offres, diese]);

  useEffect(() => {
    if (!texte || (offres && normaliser(texte).length < 2)) return;
    const c = new AbortController();
    const m = setTimeout(async () => {
      try {
        const apresDiese = diese ? texte.slice(texte.lastIndexOf("#")) : texte;
        const entier = await chercherEntreprises(apresDiese.replace("#", ""), c.signal);
        // Parmi les postes, seules les entreprises dont le nom contient ce qui
        // est tapé : la recherche en base rend aussi les villes et les secteurs.
        const parNom = (l: Entreprise[], terme: string) => {
          const n = normaliser(terme);
          return l.filter(e => e.slug && ` ${normaliser(e.name)}`.includes(` ${n}`));
        };
        let terme = apresDiese, liste = offres ? parNom(entier, apresDiese) : entier;
        if (offres && !liste.length) {
          const mot = texte.split(/\s+/).at(-1) ?? "";
          if (!diese && mot !== texte && normaliser(mot).length >= 3) {
            liste = parNom(await chercherEntreprises(mot, c.signal), mot);
            terme = mot;
          } else if (diese) liste = entier.filter(e => e.slug); // nom mal écrit : les plus ressemblants
        }
        if (!c.signal.aborted) setTrouvees({ pour: texte, terme, liste });
      } catch {
        // Recherche en panne : on n'attend plus de nom d'entreprise pour ce texte.
        if (!c.signal.aborted) setTrouvees({ pour: texte, terme: texte, liste: [] });
      }
    }, 150);
    return () => { clearTimeout(m); c.abort(); };
  }, [texte, offres, diese]);

  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: PointerEvent) => { if (!boite.current?.contains(e.target as Node)) setOuvert(false); };
    document.addEventListener("pointerdown", dehors);
    return () => document.removeEventListener("pointerdown", dehors);
  }, [ouvert]);

  const entreprises = texte
    ? trouvees.liste.filter(e => !tags.some(x => x.slug === e.slug)).slice(0, offres ? 5 : 30)
    : [];
  const aJour = trouvees.pour === texte;
  // Un nom d'entreprise écrit en entier n'est pas un poste : on attend le tag
  // au lieu d'afficher « aucune offre ».
  const nomExact = offres && aJour && entreprises.some(e => normaliser(e.name) === normaliser(trouvees.terme));

  useEffect(() => {
    if (!offres || saisie === q || diese || nomExact) return;
    // Tant qu'on ne sait pas si c'est une entreprise, on patiente un peu : sur
    // un réseau lent, « rolex » partait comme un poste, corrigé en « role ».
    const minuteur = setTimeout(() => onQ(saisie), !texte || aJour ? 250 : 2500);
    return () => clearTimeout(minuteur);
  }, [saisie, q, onQ, offres, diese, nomExact, texte, aJour]);

  const chercher = (s: string) => { setSaisie(s); onQ(s); setOuvert(false); };
  const completer = (mot: string) => chercher([...saisie.split(/\s+/).slice(0, -1), mot].join(" ").trim());
  const poserTag = (e: Entreprise) => {
    if (!e.slug) return;
    const fin = texte.toLowerCase().lastIndexOf(trouvees.terme.toLowerCase());
    const reste = fin >= 0 ? texte.slice(0, fin).trim() : "";
    if (tags.length < MAX_TAGS) onTags?.([...tags, { slug: e.slug, name: e.name }]);
    setSaisie(reste);
    onQ(reste);
    setOuvert(false);
    champ.current?.focus();
  };
  const retirerTag = (slug: string) => onTags?.(tags.filter(x => x.slug !== slug));
  const ouvrirFiche = (e: Entreprise | EntrepriseRecente) => {
    ajouterRecente({ id: e.id, name: e.name, city: e.city, sector: e.sector });
    setOuvert(false);
    router.push(urlFiche(e));
  };

  const valider = () => {
    // Entrée avant la réponse : on retient le geste, il s'applique à l'arrivée.
    if (texte && !aJour) { setEnAttente(texte); return; }
    if (offres) {
      if (entreprises.length && aJour && (diese || nomExact)) { poserTag(entreprises.find(e => normaliser(e.name) === normaliser(trouvees.terme)) ?? entreprises[0]); return; }
      if (diese) return;
      chercher(saisie);
      champ.current?.blur();
      return;
    }
    if (!texte) return;
    if (entreprises[0]) ouvrirFiche(entreprises[0]); else onQ(texte);
  };
  useEffect(() => {
    if (!enAttente || !aJour) return;
    const m = setTimeout(() => { setEnAttente(""); if (enAttente === texte) valider(); }, 0);
    return () => clearTimeout(m);
  });

  const metiers = texte ? [] : t("recherche.metiers").split(",");
  const propositions = offres && texte && !diese ? mots.filter(m => normaliser(m.mot).startsWith(normaliser(dernier)) && normaliser(m.mot) !== normaliser(dernier)) : [];
  const rienTrouve = !offres && !!texte && aJour && !entreprises.length;
  const montrer = ouvert && (metiers.length > 0 || propositions.length > 0 || entreprises.length > 0 || (!!texte && (!offres || (!aJour && normaliser(texte).length >= 2))));

  return (
    <div className="recherche-offres">
      <style>{STYLES}</style>
      <div className="recherche-offres-boite" ref={boite}>
        <div className="recherche-offres-champ" onClick={e => { if (e.target === e.currentTarget) champ.current?.focus(); }}>
          <Search size={18} aria-hidden="true" className="loupe" />
          {offres && tags.map(x => (
            <span key={x.slug} className="tag-entreprise">
              <span className="nom">#{x.name}</span>
              <button type="button" onClick={() => retirerTag(x.slug)} aria-label={t("offres.retirerEntreprise", { nom: x.name })}><X size={14} aria-hidden="true" /></button>
            </span>
          ))}
          <input
            ref={champ}
            type="text"
            inputMode="search"
            value={saisie}
            onChange={e => { setSaisie(e.target.value); setOuvert(true); }}
            onFocus={() => { setRecentes(lireRecentes()); setOuvert(true); }}
            onKeyDown={e => {
              if (e.key === "Escape") setOuvert(false);
              if (e.key === "Enter") valider();
              if (e.key === "Backspace" && !saisie && tags.length) retirerTag(tags[tags.length - 1].slug);
            }}
            placeholder={offres ? (tags.length ? t("offres.ajouter") : t("offres.placeholder")) : t("recherche.placeholder")}
            aria-label={offres ? t("offres.rechercheAria") : t("recherche.titre")}
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
          {(saisie || tags.length > 0) && (
            <button type="button" className="effacer" onClick={() => { setSaisie(""); if (offres) { onQ(""); if (tags.length) onTags?.([]); } champ.current?.focus(); }} aria-label={t("offres.effacerRecherche")}>
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        {montrer && (
          <div className="recherche-offres-props">
            {!offres && !texte && recentes.length > 0 && <>
              <p className="titre">{t("recherche.recentes")}<button type="button" onClick={() => setRecentes(viderRecentes())}>{t("recherche.toutEffacer")}</button></p>
              {recentes.slice(0, 4).map(r => (
                <button key={r.id} type="button" className="ligne" onClick={() => ouvrirFiche(r)}>
                  <span>{r.name}</span><small>{nomVille(r.city, langue)}</small>
                </button>
              ))}
            </>}
            {metiers.length > 0 && <>
              <p className="titre">{t("recherche.populaires")}</p>
              <div className="puces">{metiers.map(m => <button key={m} type="button" onClick={() => chercher(m)}>{m}</button>)}</div>
            </>}
            {!offres && texte.length >= 2 && (
              <button type="button" className="ligne" onClick={() => {
                setOuvert(false);
                const e = aJour ? entreprises.find(x => x.slug && normaliser(x.name) === normaliser(texte)) : undefined;
                if (e?.slug) onTags?.([{ slug: e.slug, name: e.name }]); else onQ(texte);
              }}>
                <span className="vers-offres"><Briefcase size={16} aria-hidden="true" />{t("recherche.offresPour", { q: texte })}</span>
              </button>
            )}
            {texte && !aJour && !entreprises.length && !propositions.length && <p className="vide">{t("recherche.enCours")}</p>}
            {rienTrouve && <p className="vide">{t("recherche.aucunePour", { q: texte })}</p>}
            {entreprises.map(e => (
              <button key={e.id} type="button" className="ligne" onClick={() => (offres ? poserTag(e) : ouvrirFiche(e))}>
                <span className={offres ? "en-tag" : undefined}>{offres ? "#" : ""}{e.name}</span>
                <small>{offres ? t("offres.entreprise") : `${nomVille(e.city, langue)} · ${nomSecteur(e.sector, langue)}`}</small>
              </button>
            ))}
            {propositions.map(p => (
              <button key={p.mot} type="button" className="ligne" onClick={() => completer(p.mot)}>
                <span>{[...saisie.split(/\s+/).slice(0, -1), p.mot].join(" ")}</span>
                <small>{t("offres.nbOffres", { n: p.n })}</small>
              </button>
            ))}
          </div>
        )}
      </div>
      {/* Ce que la recherche a compris : la personne voit que « vendeur »
          cherche aussi « Verkauf » et « Sales », et que « 80% » filtre le taux. */}
      {offres && compris && (compris.compris.length > 0 || compris.equivalences.length > 0) && (
        <p className="recherche-offres-compris">
          {compris.compris.map(c => <span key={c} className="carte-offre-pastille">{c}</span>)}
          {compris.equivalences.map(e => (
            <span key={e.mot}>
              {e.corrige ? <>{t("offres.comprisComme", { mot: e.mot, corrige: e.corrige })}{e.traduit ? ", " : ""}</> : null}
              {e.traduit ? (e.corrige ? t("offres.traduitApres") : t("offres.traduit", { mot: e.mot })) : null}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

const STYLES = `
  .recherche-offres { margin: 0 0 16px; }
  .recherche-offres-boite { position: relative; }
  .recherche-offres-champ { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; min-height: 48px; padding: 4px 52px 4px 14px; border-radius: 14px; background: var(--surface); border: 1px solid var(--border2); color: var(--text-muted); cursor: text; transition: border-color .15s, box-shadow .15s; }
  .recherche-offres-champ:focus-within { border-color: var(--brand); box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 18%, transparent); }
  .recherche-offres-champ .loupe { flex: none; }
  .recherche-offres-champ input { flex: 1 1 120px; min-width: 0; height: 36px; color: var(--text); font: inherit; font-size: 16px; }
  /* La règle globale des champs (bordure et halo violets au focus) dessinait
     un second cadre à l'intérieur de la boîte : c'est la boîte qui s'allume.
     Sélecteur volontairement plus précis que la règle globale
     « input:not(…):not(…):not(…):focus » : à !important égal, c'est la plus
     précise qui gagne. En mode sombre, le navigateur peignait aussi son propre fond. */
  .recherche-offres .recherche-offres-champ input:not([type="checkbox"]):not([type="radio"]):not([type="range"]),
  .recherche-offres .recherche-offres-champ input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):focus,
  .recherche-offres .recherche-offres-champ input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):focus-visible {
    border: 0 !important; box-shadow: none !important; outline: none !important; padding: 0; border-radius: 0; -webkit-appearance: none; appearance: none;
    background: transparent !important; background-color: transparent !important; }
  .recherche-offres-champ input:-webkit-autofill { -webkit-box-shadow: 0 0 0 40px var(--surface) inset !important; -webkit-text-fill-color: var(--text); }
  .recherche-offres-champ button { flex: none; border: 0; display: grid; place-items: center; cursor: pointer; }
  .recherche-offres-champ .effacer { position: absolute; top: 4px; right: 5px; width: 38px; height: 38px; border-radius: 10px; background: var(--surface2); color: var(--text-muted); }
  .tag-entreprise { display: inline-flex; align-items: center; max-width: 100%; height: 36px; border-radius: 10px; background: color-mix(in srgb, var(--brand) 13%, transparent); color: var(--brand); font-size: 14.5px; font-weight: 700; }
  .tag-entreprise .nom { padding-left: 10px; max-width: 190px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tag-entreprise button { width: 34px; height: 36px; background: none; color: inherit; border-radius: 10px; }
  @media (max-width: 768px) { .tag-entreprise, .tag-entreprise button { height: 40px; } .tag-entreprise button { width: 40px; } }
  .recherche-offres-props { position: absolute; top: calc(100% + 6px); left: 0; right: 0; z-index: 600; max-height: min(460px, 60vh); overflow-y: auto; overscroll-behavior: contain; background: var(--surface); border: 1px solid var(--border2); border-radius: 14px; box-shadow: 0 12px 32px rgba(0,0,0,.14); padding: 6px; }
  .recherche-offres-props button { cursor: pointer; }
  .recherche-offres-props button.ligne { width: 100%; min-height: 48px; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 0 12px; border: 0; border-radius: 10px; background: none; color: var(--text); font: inherit; font-size: 15px; font-weight: 600; text-align: left; }
  .recherche-offres-props button.ligne > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .recherche-offres-props .vers-offres { display: inline-flex; align-items: center; gap: 10px; }
  .recherche-offres-props .vers-offres svg, .recherche-offres-props .en-tag { color: var(--brand); flex: none; }
  .recherche-offres-props button.ligne small { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-muted); font-size: 12.5px; font-weight: 500; }
  .recherche-offres-props button.ligne:hover, .recherche-offres-props button.ligne:focus-visible { background: var(--surface2); }
  .recherche-offres-props .titre { font-size: 12.5px; font-weight: 700; color: var(--text-muted); padding: 6px 8px 8px; margin: 0; }
  .recherche-offres-props .titre button { float: right; border: 0; background: none; padding: 8px; margin: -8px; font: inherit; color: var(--text-muted); }
  .recherche-offres-props .vide { font-size: 14px; color: var(--text-muted); padding: 12px; margin: 0; }
  .recherche-offres-props .puces { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 6px 6px; }
  .recherche-offres-props .puces button { min-height: 40px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--border2); background: var(--surface); color: var(--text); font: inherit; font-size: 14px; font-weight: 600; }
  .recherche-offres-compris { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin: 10px 2px 0; font-size: 13.5px; color: var(--text-muted); line-height: 1.45; }
`;
