"use client";

import { cheminSansLangue } from "@/i18n/chemin";
import { lireContexteUtilisateur } from "@/lib/contexteUtilisateur";
import { useT } from "@/i18n/FournisseurLangue";
import { useEffect, useState, useLayoutEffect } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Shield, Building2, User } from "lucide-react";
import { LienExplorer } from "./LienExplorer";
import { NavLinks } from "./NavLinks";
import { BottomNav } from "./BottomNav";
import { ClassementBouton } from "./ClassementBouton";
import { obtenir, lireCache, ecrireCache, oublier, CLE_PROFIL, CLE_FAVORIS, CLE_CONTEXTE } from "@/lib/cacheSession";
import { idsFavorisInvite, viderFavorisInvite } from "@/lib/favorisInvite";
import { importerFavorisInvite } from "@/lib/actions/favorites";
import { collecterCouvertures, prechargerVignettes, prechargerCartes } from "@/components/CoverImage";
import { Logo } from "@/components/Logo";
import { chargerSignets, idsOffresAppareil } from "@/lib/offresEnregistrees";

type UserCtx = {
  isLoggedIn: boolean;
  isAdmin: boolean;
  estEntreprise?: boolean;
  penaltyCredits: number;
  unreadCount: number;
};

/**
 * Les favoris gardés dans le navigateur avant d'avoir un compte rejoignent le
 * compte. Un seul envoi à la fois (le verrou évite deux envois si deux
 * composants le demandent), et le navigateur n'est vidé qu'après réussite :
 * en cas d'échec réseau, on retentera à la page suivante, sans rien perdre.
 */
let fusionEnCours = false;
async function fusionnerFavorisInvite() {
  const ids = idsFavorisInvite();
  if (!ids.length || fusionEnCours) return;
  fusionEnCours = true;
  try {
    await importerFavorisInvite(ids);
    viderFavorisInvite();
    oublier(CLE_FAVORIS, CLE_PROFIL, CLE_CONTEXTE);
  } catch { /* on retentera */ }
  finally { fusionEnCours = false; }
}

/**
 * Les menus de l'application (Explorer, Swipe, Favoris, Recherche, Profil,
 * Classement) n'ont leur place que dans l'application. Les pages pour les
 * entreprises, la publicité, les textes légaux ou l'administration gardent
 * une barre réduite au logo : un visiteur venu lire une offre commerciale ne
 * doit pas se retrouver dans la navigation du chercheur d'emploi.
 */
const PAGES_APPLI = ["/explore", "/favorites", "/ranking", "/profile", "/company", "/entreprise", "/emploi", "/notifications",
  // L'espace entreprise est réservé aux comptes connectés : ses menus
  // permettent de repasser à l'exploration sans chercher.
  "/espace-entreprise"];
function estPageAppli(cheminBrut: string) {
  // Les pages allemandes portent le préfixe /de : sans le retirer, aucune
  // page en allemand n'avait ses menus.
  const chemin = cheminSansLangue(cheminBrut);
  if (chemin === "/profile/ads" || chemin.startsWith("/profile/ads/")) return false;
  return PAGES_APPLI.some(p => chemin === p || chemin.startsWith(p + "/"));
}

/**
 * `ancres` : liens propres à la page, dans la barre (« Tarifs » sur la page
 * entreprises, qui descend jusqu'aux formules).
 */
/**
 * `entreprise` : pages du parcours entreprise. L'inscription candidat n'y a
 * pas sa place (le compte entreprise naît avec la demande).
 */
export function NavbarClient({ ancres = [], entreprise = false }: { ancres?: { href: string; libelle: string }[]; entreprise?: boolean } = {}) {
  const t = useT();
  const menus = estPageAppli(cheminSansLangue(usePathname()));
  // Repris de la mémoire s'il y est : la barre s'affiche alors dans le bon
  // état dès le premier rendu, sans attendre le réseau.
  // Premier rendu identique à celui du serveur (aucun compte connu), puis la
  // mémoire du navigateur est lue juste avant l'affichage. La lire dès le
  // premier rendu faisait différer la barre de la page envoyée par le
  // serveur : React levait l'erreur 418 et redessinait toute la page, sur
  // chaque page de l'application.
  const [ctx, setCtx] = useState<UserCtx | null>(null);
  useLayoutEffect(() => {
    const garde = lireCache<UserCtx>(CLE_CONTEXTE);
    if (garde) setCtx(c => c ?? garde);
  }, []);

  useEffect(() => {
    lireContexteUtilisateur<UserCtx>()
      .then((data: UserCtx) => {
        setCtx(data);
        ecrireCache(CLE_CONTEXTE, data);
        // Mémorisé pour la fiche entreprise : rendue une fois pour tout le
        // monde, elle partait en état visiteur et affichait un flou d'une
        // fraction de seconde avant de se dévoiler. La barre de navigation
        // connaît l'état dès la première page visitée, donc bien avant.
        try { localStorage.setItem("workie_connecte", data.isLoggedIn ? "1" : "0"); } catch { /* sans conséquence */ }

        // Profil et favoris chargés d'avance, dès qu'on sait qui regarde.
        //
        // Ces deux pages sont des coquilles statiques : leur contenu arrive
        // après. Le préchargement n'existait qu'au survol du lien, ce qui ne
        // laisse aucune avance sur un clic rapide — d'où le squelette puis
        // l'apparition brutale des informations, alors même qu'elles étaient
        // déjà connues une seconde plus tôt.
        //
        // Deux requêtes de plus par session, en arrière-plan, contre une
        // arrivée instantanée à chaque visite : le compte est vite fait.
        //
        // Leurs images aussi, une fois les données arrivées et la page au
        // calme : sans cela, le profil et les favoris s'affichaient avec leurs
        // textes, puis leurs photos une à une.
        if (data.isLoggedIn) {
          void fusionnerFavorisInvite();
          // Offres gardées comme visiteur : la reprise dans le compte se fait
          // au chargement des signets. Seulement s'il y en a, pour ne pas
          // ajouter une requête à chaque session.
          if (idsOffresAppareil().length) void chargerSignets();
          obtenir(CLE_PROFIL, "/api/user/profile")
            .then(({ donnees }) => prechargerVignettes(collecterCouvertures(donnees)))
            .catch(() => { /* sans conséquence */ });
          obtenir(CLE_FAVORIS, "/api/user/favorites")
            .then(({ donnees }) => prechargerCartes(collecterCouvertures(donnees)))
            .catch(() => { /* sans conséquence */ });
        }
      })
      .catch(() => setCtx({ isLoggedIn: false, isAdmin: false, penaltyCredits: 0, unreadCount: 0 }));
  }, []);

  const isLoggedIn = ctx?.isLoggedIn ?? false;
  const isAdmin = ctx?.isAdmin ?? false;

  return (
    <>
      <nav className="barre-haut" style={{
        position: "sticky", top: 0, zIndex: 40,
        background: "var(--nav-bg)",
        borderBottom: "1px solid var(--nav-border)",
        padding: "0 16px", height: 56,
        display: "flex", alignItems: "center", justifyContent: "space-between",
        gap: 8,
      }}>
        {isLoggedIn
          ? <LienExplorer style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: 8 }}><Logo taille={28} /></LienExplorer>
          : <Link href="/" style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: 8 }}><Logo taille={28} /></Link>}

        {/* Menus et recherche pour tous : le site se parcourt entièrement sans
            compte (favoris gardés dans le navigateur, profil visiteur). */}
        <div className="nav-links-desktop" style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {menus && <NavLinks entreprise={isLoggedIn && !!ctx?.estEntreprise} />}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {/* Accès administration, hors du groupe masqué sur téléphone.
              Il vivait dans .nav-links-desktop, que le mobile cache en entier :
              il n'existait donc que sur ordinateur. Ici il reste atteignable
              partout, et le libellé s'efface sur les petits écrans pour ne
              laisser que l'écusson, sans rien serrer.

              Ce n'est qu'un raccourci : /admin redirige les non-administrateurs,
              la page d'édition revérifie le rôle, et l'action d'écriture le
              relit en base. `isAdmin` part de faux et ne devient vrai que si le
              serveur l'affirme. */}
          {isLoggedIn && isAdmin && (
            <Link href="/admin" className="nav-admin" aria-label={t("menu.administration")}>
              <Shield size={14} aria-hidden="true" />
              <span className="nav-label">Admin</span>
            </Link>
          )}
          {/* Compte entreprise : l'espace entreprise est dans les menus, à la
              place du profil ; le profil personnel passe dans cette pastille. */}
          {isLoggedIn && ctx?.estEntreprise && (
            <Link href="/profile" className="nav-admin" aria-label={t("menu.profil")}>
              <User size={14} aria-hidden="true" />
              <span className="nav-label">{t("menu.profil")}</span>
            </Link>
          )}
          {menus && <ClassementBouton />}
          {/* Cloche retirée : aucune notification n'a jamais été émise — table vide —
              et un bouton qui ne mène à rien coûte de l'attention. La page et la
              table restent en place, il suffira de rétablir cette ligne. */}
              {/* {isLoggedIn && <NavBell initialUnread={ctx?.unreadCount ?? 0} />} */}
          {ancres.map(a => (
            <a key={a.href} href={a.href} className="nav-ancre">{a.libelle}</a>
          ))}
          {!isLoggedIn && ctx !== null && !entreprise && (
            <Link href="/signup" style={{
              fontSize: 13, fontWeight: 700, textDecoration: "none",
              background: "var(--brand)",
              color: "#fff", borderRadius: 8, padding: "7px 14px",
            }}>
              {t("menu.inscrire")}
            </Link>
          )}
        </div>
      </nav>

      {menus && <BottomNav entreprise={isLoggedIn && !!ctx?.estEntreprise} />}
      <div id="main-content" tabIndex={-1} style={{ outline: "none" }} />
    </>
  );
}
