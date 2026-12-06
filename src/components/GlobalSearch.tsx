"use client";

import { cheminSansLangue } from "@/i18n/chemin";
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { useRouter, usePathname } from "next/navigation";
import { Search, X, ArrowLeft, Briefcase } from "lucide-react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { lireRecentes, ajouterRecente, retirerRecente, viderRecentes, type EntrepriseRecente } from "@/lib/recherchesRecentes";
import { urlFiche } from "@/lib/urlFiche";
import { useT, useLangue } from "@/i18n/FournisseurLangue";
import { nomVille } from "@/i18n/lieux";
import { nomSecteur } from "@/i18n/secteurs";

type Suggestion = { id: string; name: string; city: string; sector: string; logo_url?: string | null };

export function GlobalSearch({ onClose }: { onClose: () => void }) {
  const t = useT();
  const langue = useLangue();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [mounted, setMounted] = useState(false);
  // Hauteur du clavier, zero quand il est ferme.
  const [clavier, setClavier] = useState(0);
  const [recentes, setRecentes] = useState<EntrepriseRecente[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const departToucherRef = useRef<number | null>(null);

  // Portail : il n'a pas d'équivalent dans le HTML du serveur.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useLayoutEffect(() => { setMounted(true); }, []);

  /*
   * Fermer, c'est revenir en arriere.
   *
   * L'entree d'historique posee a l'ouverture doit etre consommee par la
   * fermeture, sinon elle s'accumule. Le retour declenche `popstate`, qui
   * appelle `onClose` : un seul chemin de fermeture, quel que soit le geste.
   *
   * Surtout, cette consommation ne doit jamais se faire au demontage. Elle y
   * etait, et elle annulait la navigation : cliquer sur une entreprise fermait
   * la recherche, le demontage revenait en arriere, et le clic se perdait. On
   * repartait sur Explorer au lieu d'ouvrir la fiche.
   */
  // onClose passe par une référence : les effets ci-dessous ne doivent
  // tourner qu'une fois par ouverture, quel que soit le rendu du parent.
  const fermerRef = useRef(onClose);
  // Vrai quand on quitte vers une autre page : pas de retour au défilement d'avant.
  const quitteRef = useRef(false);
  useEffect(() => { fermerRef.current = onClose; }, [onClose]);
  const fermer = useCallback(() => {
    if (history.state?.recherche) history.back();
    else fermerRef.current();
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRecentes(lireRecentes());
    setTimeout(() => inputRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") fermer(); };
    document.addEventListener("keydown", onKey);

    /*
     * La page dessous est immobilisée, vraiment.
     *
     * `overflow: hidden` sur la racine ne suffit pas sur iPhone : le doigt
     * continue d'entraîner la page, la fenêtre de recherche reste fixe
     * par-dessus, et le geste semble ne rien faire. Avec le clavier ouvert,
     * l'écran se met en plus à rebondir. Vu de l'utilisateur, la recherche est
     * bloquée.
     *
     * La seule méthode qui tienne sur iPhone est de sortir la page du flux, à
     * sa position exacte, puis de l'y remettre à la fermeture. Le décalage que
     * cette méthode provoquait vient d'un retour à zéro ; on retient donc la
     * position et on la rétablit.
     */
    document.documentElement.classList.add("recherche-ouverte");
    const y = window.scrollY;
    const style = document.body.style;
    const memoire = { position: style.position, top: style.top, left: style.left, right: style.right, width: style.width };
    style.position = "fixed";
    style.top = `-${y}px`;
    style.left = "0";
    style.right = "0";
    style.width = "100%";
    document.documentElement.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("recherche-ouverte");
      document.documentElement.style.overflow = "";
      style.position = memoire.position;
      style.top = memoire.top;
      style.left = memoire.left;
      style.right = memoire.right;
      style.width = memoire.width;
      // Vers une autre page : elle s'ouvre en haut, pas à la position de l'ancienne.
      window.scrollTo(0, quitteRef.current ? 0 : y);
    };
  }, [fermer]);

  /*
   * Quitter vers une autre page depuis la barre du bas.
   *
   * La recherche reste affichée pendant que la page suivante se prépare, puis
   * s'efface quand elle est là. Revenir d'abord sur la page d'en dessous la
   * faisait réapparaître un instant, avec son défilement : un flash entre deux
   * onglets. La nouvelle page a remplacé l'entrée d'historique de la
   * recherche : il n'y a rien à consommer.
   */
  const cheminDepart = useRef<string | null>(null);
  const chemin = cheminSansLangue(usePathname());
  useEffect(() => {
    if (cheminDepart.current === null) { cheminDepart.current = chemin; return; }
    if (chemin !== cheminDepart.current) { quitteRef.current = true; fermerRef.current(); }
  }, [chemin]);
  useEffect(() => {
    const quitter = () => { quitteRef.current = true; fermerRef.current(); };
    window.addEventListener("workie:recherche-quitter", quitter);
    return () => window.removeEventListener("workie:recherche-quitter", quitter);
  }, []);

  /*
   * Seule la dernière frappe décide de ce qui s'affiche.
   *
   * Les réponses n'arrivent pas dans l'ordre où elles sont parties : en
   * écrivant vite plusieurs recherches de suite, une réponse vide partie plus
   * tôt revenait après la bonne et effaçait les résultats. L'écran annonçait
   * alors « Aucun résultat » pour un nom parfaitement juste, et rien ne le
   * corrigeait tant qu'on ne changeait pas la saisie.
   *
   * Chaque recherche porte donc un numéro, et une réponse dont le numéro n'est
   * plus le dernier est ignorée. La précédente est annulée au passage, pour ne
   * pas laisser courir une requête dont on ne veut plus.
   */
  const dernierRef = useRef(0);
  const controleurRef = useRef<AbortController | null>(null);

  /*
   * Mémoire des réponses déjà reçues pendant la session.
   *
   * Taper, effacer, retaper repassait chaque fois par le serveur. Au bout d'un
   * moment la limite de requêtes était atteinte, le serveur refusait, et le
   * refus était affiché comme « Aucun résultat ». Une saisie déjà vue s'affiche
   * désormais instantanément, sans requête.
   */
  const memoireRef = useRef(new Map<string, Suggestion[]>());

  const search = useCallback((brut: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    controleurRef.current?.abort();
    const numero = ++dernierRef.current;
    const q = brut.trim().replace(/\s+/g, " ");
    if (!q) { setSuggestions([]); setLoading(false); return; }
    const cle = q.toLowerCase();
    const connu = memoireRef.current.get(cle);
    if (connu) { setSuggestions(connu); setLoading(false); return; }
    setLoading(true);

    // Un échec (réseau, limite, serveur) n'est jamais montré comme une absence
    // de résultat : on garde l'affichage précédent et on réessaie.
    const tenter = async (essai: number): Promise<void> => {
      if (numero !== dernierRef.current) return;
      const controleur = new AbortController();
      controleurRef.current = controleur;
      try {
        const res = await fetch(`/api/companies/search?q=${encodeURIComponent(q)}`, { signal: controleur.signal });
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        const liste: Suggestion[] = data.companies ?? [];
        memoireRef.current.set(cle, liste);
        if (numero !== dernierRef.current) return;
        setSuggestions(liste);
        setLoading(false);
      } catch (e) {
        if (numero !== dernierRef.current || (e as Error)?.name === "AbortError") return;
        if (essai < 3) { setTimeout(() => { void tenter(essai + 1); }, 600 * (essai + 1)); return; }
        setLoading(false);
      }
    };
    debounceRef.current = setTimeout(() => { void tenter(0); }, 180);
  }, []);

  // La recherche est lancee par la frappe, et son resultat est un etat :
  // c'est le seul endroit ou il peut etre pose.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { search(query); }, [query, search]);

  /*
   * La fenetre couvre tout l'ecran, et recule ses resultats au-dessus du
   * clavier.
   *
   * Premiere tentative : raccourcir la fenetre a la hauteur visible. C'etait
   * pire. Sur iPhone la page ne bouge pas quand le clavier monte ; une fenetre
   * raccourcie laissait donc voir la page dessous, entre son bord et le
   * clavier. Le fond doit couvrir tout l'ecran, toujours.
   *
   * Ce qui change, c'est la place laissee aux resultats : on retranche la
   * hauteur du clavier au bas de la liste, sinon les dernieres lignes sont
   * derriere lui et inatteignables. Aucune unite CSS ne decrit le clavier,
   * seul visualViewport le connait.
   */
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    // La hauteur ne se repose que lorsqu'elle change vraiment : le clavier
    // envoie une rafale d'événements en montant et en descendant, et chacun
    // refaisait la liste pour la même valeur.
    const suivre = () => {
      const hauteur = Math.max(0, Math.round(window.innerHeight - vv.height));
      setClavier(actuel => (Math.abs(actuel - hauteur) > 2 ? hauteur : actuel));
    };
    suivre();
    vv.addEventListener("resize", suivre);
    return () => { vv.removeEventListener("resize", suivre); };
  }, []);

  /*
   * Le geste de retour ferme la recherche.
   *
   * La fenetre n'est pas une page : elle se superpose a celle qu'on regardait.
   * Glisser vers l'arriere quittait donc cette page, et la recherche restait
   * affichee par-dessus la precedente. On ajoute une entree d'historique a
   * l'ouverture, que le geste consomme : il ferme la recherche, et la page
   * dessous ne bouge pas.
   */
  useEffect(() => {
    history.pushState({ recherche: true }, "");
    const retour = () => fermerRef.current();
    window.addEventListener("popstate", retour);
    // Fermeture demandée par la barre du bas quand l'entrée d'historique n'est
    // plus là (rare) ; sinon elle passe par un retour en arrière, comme ici.
    window.addEventListener("workie:recherche-fermer", retour);
    return () => { window.removeEventListener("popstate", retour); window.removeEventListener("workie:recherche-fermer", retour); };
    // Une seule fois par ouverture : relancé à chaque rendu du parent (la
    // fonction onClose change d'identité), il empilait une entrée d'historique
    // de plus à chaque fois.
  }, []);

  // Les 3 premiers résultats sont ceux qu'on ouvre presque toujours : on les
  // prépare dès qu'ils s'affichent, après une courte pause dans la frappe.
  useEffect(() => {
    if (loading || suggestions.length === 0) return;
    const t = setTimeout(() => {
      for (const s of suggestions.slice(0, 3)) router.prefetch(urlFiche(s));
    }, 300);
    return () => clearTimeout(t);
  }, [suggestions, loading, router]);

  // Recherche d'offres : la même saisie, dans la vue Offres d'Explorer. Déjà
  // sur Explorer, l'adresse change sans changer de page : on ferme nous-mêmes.
  const versOffres = (q: string) => (ev: React.MouseEvent) => {
    ev.preventDefault();
    const href = `/explore?vue=offres&q=${encodeURIComponent(q.trim())}`;
    if (cheminSansLangue(window.location.pathname) === "/explore") {
      // Explorer reçoit la recherche directement et réécrit lui-même son
      // adresse ; la recherche s'efface sans revenir en arrière.
      window.dispatchEvent(new CustomEvent("workie:recherche-offres", { detail: q.trim() }));
      if (history.state?.recherche) history.replaceState({}, "");
      window.dispatchEvent(new Event("workie:recherche-quitter"));
      return;
    }
    router.replace(href);
  };
  const ligneOffres = (q: string) => (
    <a href={`/explore?vue=offres&q=${encodeURIComponent(q.trim())}`} onClick={versOffres(q)} className="gs-row">
      <Briefcase size={16} color="var(--brand)" aria-hidden="true" style={{ flexShrink: 0 }} />
      <p style={{ flex: 1, minWidth: 0, fontSize: 14.5, fontWeight: 600, color: "var(--text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {t("recherche.offresPour", { q: q.trim() })}
      </p>
    </a>
  );

  const ouvrir = (e: Suggestion) => {
    setRecentes(ajouterRecente({ id: e.id, name: e.name, city: e.city, sector: e.sector }));
    // La recherche reste affichée jusqu'à ce que la fiche soit là : elle
    // s'efface au changement de page (voir « Quitter vers une autre page »).
    // Déjà sur cette fiche : aucun changement ne viendra, on ferme.
    if (urlFiche(e) === window.location.pathname) fermer();
  };

  if (!mounted) return null;

  return createPortal(
    <div
      className="recherche-globale"
      style={{
        position: "fixed", inset: 0,
        zIndex: 10100,
        background: "var(--bg)",
        display: "flex", flexDirection: "column",
        animation: "gsIn 0.15s ease both",
        overscrollBehavior: "none",
      }}
    >
      <style>{`
        @keyframes gsIn { from { opacity: 0; } to { opacity: 1; } }
        .gs-row {
          display: flex; align-items: center; gap: 14px;
          padding: 14px 20px;
          border-bottom: 1px solid var(--border);
          text-decoration: none;
          cursor: pointer;
          transition: background 0.1s;
        }
        .gs-row:active { background: var(--surface2); }
        .gs-puce { display: inline-flex; align-items: center; min-height: 40px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--border2); background: var(--surface); color: var(--text); font-size: 14px; font-weight: 600; text-decoration: none; }
        .gs-puce:active { background: var(--surface2); }
        @media (hover: hover) { .gs-puce:hover { background: var(--surface2); } }
        @media (hover: hover) { .gs-row:hover { background: var(--surface2); } }
        .gs-scroll { overflow-y: auto; flex: 1; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; touch-action: pan-y; }
        .gs-scroll::-webkit-scrollbar { display: none; }
      `}</style>

      {/* Top bar — fixed height, never moves */}
      <div style={{
        display: "flex", alignItems: "center", gap: 8,
        padding: "8px 12px",
        borderBottom: "1px solid var(--border)",
        flexShrink: 0,
        background: "var(--bg)",
      }}>
        <button
          onClick={fermer}
          aria-label={t("recherche.fermer")}
          style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 40, height: 40, borderRadius: 10, background: "none", border: "none", cursor: "pointer", color: "var(--text)", flexShrink: 0 }}
        >
          <ArrowLeft size={21} aria-hidden="true" />
        </button>

        <div style={{ position: "relative", flex: 1 }}>
          <Search size={15} aria-hidden="true" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", pointerEvents: "none" }} />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key === "Enter" && suggestions[0]) { ouvrir(suggestions[0]); router.replace(urlFiche(suggestions[0])); }
              if (e.key === "Escape") fermer();
            }}
            placeholder={t("recherche.placeholder")}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            inputMode="search"
            style={{
              width: "100%", height: 42, borderRadius: 10,
              background: "var(--surface2)", border: "1px solid var(--border2)",
              padding: "0 36px 0 38px", fontSize: 16, color: "var(--text)",
              outline: "none", boxSizing: "border-box",
            }}
          />
          {query && (
            <button
              onClick={() => { setQuery(""); setSuggestions([]); inputRef.current?.focus(); }}
              aria-label={t("recherche.effacer")}
              style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", display: "flex", padding: 4 }}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Results */}
      {/* Le clavier se retire des qu'on fait defiler.
          Il occupe la moitie de l'ecran : le garder ouvert pendant qu'on
          parcourt une liste, c'est parcourir une liste dans une fente. C'est
          ce que font les applications, et c'est aussi ce qui evite que la
          page se decroche derriere lui sur iPhone. */}
      <div
        className="gs-scroll"
        onTouchStart={e => {
          departToucherRef.current = e.touches[0]?.clientY ?? null;
          /*
           * La fiche touchée est préchargée dès que le doigt se pose : le temps
           * de le lever, son code et ses données sont déjà là, et l'ouverture
           * n'attend plus le réseau.
           */
          const lien = (e.target as HTMLElement).closest?.("a[href^='/company/'], a[href^='/entreprise/']");
          const href = lien?.getAttribute("href");
          if (href) router.prefetch(href);
        }}
        onTouchEnd={e => {
          /*
           * Un simple toucher n'est pas un défilement.
           *
           * Fermer le clavier sur un toucher faisait remonter la liste sous le
           * doigt au moment du clic : le clic tombait à côté et il fallait
           * toucher l'entreprise une seconde fois. On ne retire le clavier que
           * si le doigt a réellement fait défiler la liste.
           */
          const depart = departToucherRef.current;
          departToucherRef.current = null;
          const fin = e.changedTouches[0]?.clientY;
          if (depart === null || fin === undefined || Math.abs(fin - depart) < 10) return;
          /*
           * Le clavier se retire quand le doigt se lève, jamais avant.
           *
           * Retirer le clavier pendant le geste change la hauteur visible, donc
           * la mise en page de la liste, au moment précis où elle défile :
           * iPhone abandonne alors le défilement en cours, et la liste se fige
           * sous le doigt. C'est ce qu'on voyait en cherchant « banque » puis
           * en faisant défiler les résultats.
           *
           * Posé sur la fin du geste, le retrait ne coupe plus rien : on fait
           * défiler, on lève le doigt, le clavier descend et la liste occupe
           * tout l'écran.
           */
          if (document.activeElement === inputRef.current) inputRef.current?.blur();
        }}
        style={{ paddingBottom: clavier }}
      >
        {loading && (
          <div style={{ padding: "16px 20px", fontSize: 13, color: "var(--text-muted)" }}>{t("recherche.enCours")}</div>
        )}

        {/* Toujours une suite : sans entreprise trouvée, la saisie est souvent un métier. */}
        {!loading && query.trim().length >= 2 && ligneOffres(query)}
        {!loading && query && suggestions.length === 0 && (
          <div style={{ padding: "40px 20px", textAlign: "center" }}>
            <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text)", marginBottom: 6 }}>{t("recherche.aucunResultat")}</p>
            <p style={{ fontSize: 13, color: "var(--text-muted)" }}>{t("recherche.aucunePour", { q: query })}</p>
          </div>
        )}

        {suggestions.map(s => (
          <Link
            key={s.id}
            href={urlFiche(s)}
            replace
            prefetch={false}
            onClick={() => ouvrir(s)}
            className="gs-row"
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text)", marginBottom: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {s.name}
              </p>
              <p style={{ fontSize: 12, color: "var(--text-muted)" }}>{nomVille(s.city, langue)} · {nomSecteur(s.sector, langue)}</p>
            </div>
            <Search size={13} color="var(--text-muted)" aria-hidden="true" style={{ flexShrink: 0, opacity: 0.35 }} />
          </Link>
        ))}

        {/* Ce qu'on vient chercher en rouvrant la loupe.
            On revient rarement sur une recherche neuve, on revient sur celle
            d'hier. La phrase d'accueil ne s'affiche donc que la premiere
            fois, quand il n'y a rien a reprendre. */}
        {!query && recentes.length > 0 && (
          <>
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              padding: "16px 20px 10px",
            }}>
              <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>{t("recherche.recentes")}</p>
              <button
                type="button"
                onClick={() => setRecentes(viderRecentes())}
                style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 13, fontWeight: 600, color: "var(--text-muted)", fontFamily: "inherit" }}
              >
                {t("recherche.toutEffacer")}
              </button>
            </div>
            {recentes.map(r => (
              <div key={r.id} className="gs-row" style={{ cursor: "default" }}>
                <Link
                  href={urlFiche(r)}
                  replace
                  prefetch={false}
                  onClick={() => ouvrir({ ...r, logo_url: null })}
                  style={{ flex: 1, minWidth: 0, textDecoration: "none" }}
                >
                  <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text)", marginBottom: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {r.name}
                  </p>
                  <p style={{ fontSize: 12, color: "var(--text-muted)" }}>{nomVille(r.city, langue)} · {nomSecteur(r.sector, langue)}</p>
                </Link>
                {/* La croix retire la ligne, et rien d'autre : elle ne doit
                    pas ouvrir la fiche par-dessus le marche. */}
                <button
                  type="button"
                  aria-label={t("recherche.retirerRecente", { nom: r.name })}
                  onClick={e => { e.preventDefault(); e.stopPropagation(); setRecentes(retirerRecente(r.id)); }}
                  style={{
                    display: "flex", alignItems: "center", justifyContent: "center",
                    width: 32, height: 32, flexShrink: 0, marginRight: -6,
                    background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)",
                  }}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </div>
            ))}
          </>
        )}

        {!query && recentes.length === 0 && (
          <div style={{ padding: "40px 20px 20px", textAlign: "center" }}>
            <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text)", marginBottom: 6 }}>{t("recherche.titre")}</p>
            <p style={{ fontSize: 13, color: "var(--text-muted)" }}>{t("recherche.aide")}</p>
          </div>
        )}

        {/* Rien de tapé : des métiers souvent cherchés, qui mènent aux offres. */}
        {!query && (
          <div style={{ padding: "18px 20px 24px" }}>
            <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text)", marginBottom: 10 }}>{t("recherche.populaires")}</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {t("recherche.metiers").split(",").map(m => (
                <a key={m} href={`/explore?vue=offres&q=${encodeURIComponent(m)}`} onClick={versOffres(m)} className="gs-puce">{m}</a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
