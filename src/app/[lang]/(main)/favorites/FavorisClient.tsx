"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import Link from "next/link";
import { Flame } from "lucide-react";
import { LienExplorer } from "@/components/LienExplorer";
import { CompanyCard } from "@/components/CompanyCard";
import type { Company } from "@/lib/types";
import { lireCache, obtenir, lirePersistant, ecrirePersistant, CLE_FAVORIS } from "@/lib/cacheSession";
import { idsFavorisInvite, useFavorisInvite } from "@/lib/favorisInvite";
import { useRouter, useSearchParams } from "next/navigation";
import { SelecteurVue, type VueListe } from "@/components/offres/SelecteurVue";
import { FavorisOffres } from "./FavorisOffres";
import { useT } from "@/i18n/FournisseurLangue";
import { langueDocument } from "@/i18n/langueDocument";
import { riche } from "@/i18n/riche";
const GRAS = { b: (c: React.ReactNode) => <strong style={{ color: "var(--text)" }}>{c}</strong> };

/**
 * Les favoris : entreprises (flamme) ou offres (signet), au choix du même
 * sélecteur qu'Explorer. Le choix est dans l'adresse (« ?vue=offres ») : un
 * lien peut mener droit aux offres enregistrées, et le retour le retrouve.
 */
export function FavorisClient() {
  const parametres = useSearchParams();
  const router = useRouter();
  const vue: VueListe = parametres.get("vue") === "offres" ? "offres" : "entreprises";
  const t = useT();
  const changer = (v: VueListe) => router.replace(v === "offres" ? "/favorites?vue=offres" : "/favorites", { scroll: false });
  return (
    <>
      <div style={{ marginBottom: 20 }}>
        <SelecteurVue vue={vue} onChange={changer} label={t("vue.vosFavoris")} />
      </div>
      {vue === "offres" ? <FavorisOffres /> : <FavorisEntreprises />}
    </>
  );
}

/**
 * Entreprises favorites, chargées après affichage.
 *
 * La page était rendue à la demande : chaque visite attendait la validation du
 * jeton auprès de Supabase, puis la requête en base, avant de renvoyer le
 * moindre octet. La coquille arrive maintenant du cache et cette liste se
 * remplit ensuite.
 *
 * Pendant l'attente on affiche des cartes grises aux dimensions exactes des
 * vraies. C'est ce qui évite le sursaut : sans elles, la page passerait d'un
 * écran vide à une grille pleine, en poussant tout vers le bas.
 */
/** Favoris du visiteur sans compte déjà affichés pendant la visite. */
let favorisInviteVus: { cle: string; companies: Company[] } | null = null;
/** Visiteur sans compte connu de ce navigateur : sa liste se lit sans attendre. */
function departInvite(): Company[] | null {
  if (typeof window === "undefined") return null;
  try { if (localStorage.getItem("workie_connecte") === "1") return null; } catch { return null; }
  const ids = idsFavorisInvite();
  if (!ids.length) return [];
  return favorisInviteVus?.cle === ids.join(",") ? favorisInviteVus.companies : null;
}

function FavorisEntreprises() {
  const t = useT();
  // On relit la réponse brute de l'API, la même forme que celle rangée par le
  // préchargement du lien. Les deux écrivaient auparavant des formes
  // différentes — un objet d'un côté, un tableau de l'autre — et le composant
  // appelait .map sur l'objet : écran d'erreur dès qu'on effleurait le lien
  // avant d'ouvrir la page.
  const [companies, setCompanies] = useState<Company[] | null>(() => {
    const c = lireCache<{ companies?: Company[] }>(CLE_FAVORIS);
    return Array.isArray(c?.companies) ? c.companies : departInvite();
  });
  const [echec, setEchec] = useState(false);
  const [invite, setInvite] = useState(false);
  const favorisInvite = useFavorisInvite();

  // Page rechargée : la dernière liste connue de ce compte s'affiche avant la
  // peinture, puis la réponse du serveur la met à jour (comme le profil).
  useLayoutEffect(() => {
    if (companies) return;
    const garde = lirePersistant<{ compte?: string; companies?: Company[] }>(CLE_FAVORIS)?.companies ?? departInvite();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (Array.isArray(garde)) setCompanies(garde);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let annule = false;
    // Même appel que celui lancé d'avance par la barre de navigation :
    // `obtenir` le partage au lieu d'en ouvrir un second.
    obtenir<{ companies?: Company[] }>(CLE_FAVORIS, "/api/user/favorites")
      .then(({ statut, donnees }) => {
        if (statut === 401) {
          // Session expirée d'un compte (la barre l'avait vu connecté) : on
          // repasse par la déconnexion, qui purge les cookies avant la
          // connexion. Afficher les favoris de visiteur ferait croire que
          // ceux du compte sont perdus.
          let etaitConnecte = false;
          try { etaitConnecte = localStorage.getItem("workie_connecte") === "1"; } catch { /* inconnu */ }
          if (etaitConnecte) { window.location.href = "/api/auth/signout?next=/login"; return; }
          // Visiteur sans compte : ses favoris gardés dans le navigateur.
          if (annule) return;
          setInvite(true);
          const ids = idsFavorisInvite();
          if (!ids.length) { setCompanies([]); return; }
          fetch(`/api/companies/par-ids?ids=${ids.join(",")}&langue=${langueDocument()}`)
            .then(r => r.json())
            .then(d => {
              const liste: Company[] = Array.isArray(d.companies) ? d.companies : [];
              favorisInviteVus = { cle: ids.join(","), companies: liste };
              if (!annule) setCompanies(liste);
            })
            .catch(() => { if (!annule) setEchec(true); });
          return;
        }
        if (annule) return;
        if (donnees) { setCompanies(Array.isArray(donnees.companies) ? donnees.companies : []); ecrirePersistant(CLE_FAVORIS, donnees); }
        else setEchec(true);
      })
      // Un échec réseau affichait « Aucun favori pour l'instant » — un message
      // faux, qui laisse croire à une perte. On distingue les deux cas.
      .catch(() => { if (!annule) setEchec(true); });
    return () => { annule = true; };
  }, []);

  if (echec) {
    return (
      <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 20, padding: "48px 32px", textAlign: "center" }}>
        <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text)", marginBottom: 8 }}>{t("favoris.erreur")}</p>
        <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 20 }}>{t("favoris.erreurAide")}</p>
        <button
          onClick={() => window.location.reload()}
          style={{
            background: "var(--encre)", color: "var(--encre-texte)",
            fontWeight: 700, border: "none", borderRadius: 10, padding: "11px 26px",
            fontSize: 14, cursor: "pointer",
          }}
        >
          {t("favoris.reessayer")}
        </button>
      </div>
    );
  }

  if (companies === null) return <GrilleAttente />;

  // Visiteur : la liste suit ses favoris en direct (retirer une flamme ici
  // retire la carte).
  const liste = invite ? companies.filter(c => favorisInvite.has(c.id)) : companies;

  const bandeauInvite = invite && (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap",
      background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, padding: "14px 18px", marginBottom: 22 }}>
      <p style={{ fontSize: 14, color: "var(--text-muted)", lineHeight: 1.5, maxWidth: 560 }}>
        {riche(t("favoris.appareil"), GRAS)}
      </p>
      <Link href="/signup?next=/favorites" className="btn btn-encre btn-sm">{t("favoris.creerCompte")}</Link>
    </div>
  );

  if (liste.length === 0) {
    return (
      <>{bandeauInvite}
      <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 20, padding: "64px 32px", textAlign: "center" }}>
        <div style={{ width: 64, height: 64, borderRadius: "50%", background: "rgba(249,115,22,0.1)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px" }}>
          <Flame size={28} color="#f97316" aria-hidden="true" />
        </div>
        <p style={{ fontSize: 16, fontWeight: 700, color: "var(--text)", marginBottom: 8 }}>{t("favoris.aucun")}</p>
        <p style={{ fontSize: 14, color: "var(--text-muted)", marginBottom: 24 }}>{t("favoris.aucunAide")}</p>
        <LienExplorer liste="entreprises" className="btn btn-encre">{t("favoris.explorer")}</LienExplorer>
      </div>
      </>
    );
  }

  return (
    <>
      {bandeauInvite}
      {/* Repère de volume. Sans lui la grille ressemble à un mur sans fin :
          on ne sait pas si on a tout vu, ni quand la liste devient assez
          longue pour mériter une recherche. Discret et en haut de page, pas
          sur les cartes, où il ferait doublon avec le compteur 🔥. */}
      <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 16 }}>
        {t("favoris.nbEntreprises", { n: liste.length })}
      </p>
      <div className="explore-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "44px 30px" }}>
        {liste.map((c, i) => (
          <CompanyCard key={c.id} company={c} isFav isLoggedIn={!invite} priority={i < 4} />
        ))}
      </div>
    </>
  );
}

/** Mêmes dimensions que les vraies cartes, pour que rien ne bouge à l'arrivée. */
function GrilleAttente() {
  return (
    <div className="explore-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "44px 30px" }}>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="company-card" aria-hidden="true" style={{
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
      ))}
    </div>
  );
}
