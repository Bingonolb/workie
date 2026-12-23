"use client";

import { useT, useLangue } from "@/i18n/FournisseurLangue";
import { LOCALE_INTL } from "@/i18n/config";

import { ChoixLangue } from "@/i18n/ChoixLangue";
import { useEffect, useLayoutEffect, useState } from "react";
import Link from "next/link";
import { ProfileForm } from "@/components/ProfileForm";
import { ThemeToggle } from "@/components/ThemeToggle";
import { DeleteAccountButton } from "@/components/DeleteAccountButton";
import { SignOutButton } from "@/components/SignOutButton";
import type { Profile } from "@/lib/types";
import { compteCourant, lireCache, obtenir, lirePersistant, ecrirePersistant, CLE_PROFIL } from "@/lib/cacheSession";
import { LienExplorer } from "@/components/LienExplorer";
import { CoverImage } from "@/components/CoverImage";
// Les tuiles portaient des emojis dans un carre teinte. Le dessin d'un emoji
// appartient au systeme d'exploitation : il change d'un appareil a l'autre,
// n'a ni la graisse ni la geometrie des icones utilisees partout ailleurs sur
// le site, et se colore tout seul en travers de la teinte de la tuile.
import { Flame, TrendingUp, Megaphone, Download, ChevronRight, Building2, Lock, FileText } from "lucide-react";
import { revendicationOuverte, candidaturesOuvertes } from "@/lib/ouverture";
import { urlFiche } from "@/lib/urlFiche";
import { noterFicheOuverte } from "@/lib/ficheOuverte";
import { ProfilVisiteur } from "./ProfilVisiteur";

type Donnees = {
  authentifie: boolean;
  /** Destinataire declare par le serveur, revérifié avant tout affichage. */
  compte?: string;
  email: string;
  creeLe: string | null;
  profile: Profile | null;
  recentes: { id: string; name: string; city: string; subsector: string | null; cover_url: string | null; cover_color: string | null; is_verified: boolean | null }[];
  favCount: number;
  adsActives: number;
  adsTotal: number;
  pro?: { entreprise: string; slug: string; prenom: string | null; nom: string | null; fonction: string | null; email: string | null; telephone: string | null } | null;
  candidatures?: { total: number; enCours: number; poste: string; entreprise: string; etape: string } | null;
};

const etaitConnecte = () => { try { return localStorage.getItem("workie_connecte") === "1"; } catch { return false; } };

/** Une ligne en attente, à la place et à la taille du texte qui arrive. */
const Barre = ({ l, h = 13, clair = false }: { l: number | string; h?: number; clair?: boolean }) => (
  <span className="profil-barre" aria-hidden="true" style={{ width: l, height: h, background: clair ? "rgba(255,255,255,.16)" : undefined }} />
);

/**
 * Contenu de /profile, chargé après affichage.
 *
 * La page était rendue à la demande, ce qui imposait à chaque visite la
 * validation du jeton auprès de Supabase puis trois requêtes en base avant le
 * premier octet. La coquille part maintenant du cache et tout arrive ici en un
 * seul aller-retour vers /api/user/profile.
 *
 * La mise en page est identique pendant l'attente et après : mêmes blocs,
 * mêmes hauteurs, seules les valeurs changent. C'est ce qui évite que le
 * contenu saute quand les données arrivent.
 */
export function ProfilClient() {
  const t = useT();
  const langue = useLangue();
  // On repart de la dernière réponse connue : au retour sur la page, le
  // contenu est là avant même le premier rendu, plus de squelette à revoir.
  // Forme vérifiée avant usage : une valeur inattendue en mémoire ne doit
  // jamais faire tomber la page, elle doit simplement être ignorée.
  const [depuisMemoire] = useState(() => {
    const c = lireCache<Donnees>(CLE_PROFIL);
    return c && Array.isArray(c.recentes) ? c : null;
  });
  const [d, setD] = useState<Donnees | null>(depuisMemoire);
  const [echec, setEchec] = useState(false);
  const [invite, setInvite] = useState(false);
  // Faux dans le HTML du serveur, le même pour tous : il porte alors les deux
  // versions, et le script de la page montre la bonne avant React.
  const [monte, setMonte] = useState(false);

  /*
   * La derniere reponse connue, avant meme de peindre.
   *
   * La memoire de session meurt avec l'onglet : au rechargement, la page
   * repartait de rien et montrait son squelette, ses tirets et ses blocs vides
   * le temps d'un aller-retour. C'est ce clignotement qu'on voit comme « le
   * profil qui bugue au chargement », et aucune optimisation de requete ne le
   * supprime : il faut avoir la reponse avant de peindre.
   *
   * Dans un effet de disposition, et non au premier rendu : le serveur rend la
   * coquille vide, et un premier rendu client different d'elle casserait
   * l'hydratation. Un effet de disposition s'execute avant que le navigateur
   * peigne, donc l'ecran vide n'est jamais montre.
   */
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMonte(true);
    if (depuisMemoire) return;
    const garde = lirePersistant<Donnees>(CLE_PROFIL);
    if (garde && Array.isArray(garde.recentes)) { setD(garde); return; }
    // Aucun compte dans ce navigateur : la page visiteur tout de suite, sans
    // attendre que le serveur réponde qu'il ne connaît personne.
    if (!compteCourant() && !etaitConnecte()) setInvite(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let annule = false;
    // La barre de navigation a souvent déjà lancé cet appel : `obtenir`
    // partage la requête en cours au lieu d'en ouvrir une seconde.
    obtenir<Donnees>(CLE_PROFIL, "/api/user/profile")
      .then(({ statut, donnees }) => {
        // Session expirée entre le service de la coquille et cet appel : la
        // page est en cache, elle a donc pu être servie à quelqu'un qui n'a
        // plus de session valide. On repasse par la déconnexion, qui purge
        // les cookies avant d'envoyer vers la connexion.
        if (statut === 401) {
          // Session expirée d'un compte : déconnexion propre puis connexion.
          // Un visiteur sans compte, lui, voit le profil visiteur.
          if (etaitConnecte()) { window.location.href = "/api/auth/signout?next=/login"; return; }
          if (!annule) setInvite(true);
          return;
        }
        if (donnees && !annule) { setD(donnees); ecrirePersistant(CLE_PROFIL, donnees); }
        else if (!donnees && !annule) setEchec(true);
      })
      // Sans cet état, un échec laissait la page sur son squelette
      // indéfiniment, sans un mot : constaté en production pendant une
      // interruption de l'API. Un écran figé n'apprend rien à personne.
      .catch(() => { if (!annule) setEchec(true); });
    return () => { annule = true; };
  }, []);

  // Le fondu ne se joue que si les donnees ont du etre attendues : ni depuis
  // la memoire de session, ni depuis la copie durable.
  // Déclaré avant tout retour anticipé : placé après `if (echec)`, ce hook
  // n'était pas appelé dans le cas d'erreur, et React plantait la page.
  const [attendu] = useState(() => depuisMemoire === null && lirePersistant<Donnees>(CLE_PROFIL) === null);

  if (invite) return <ProfilVisiteur />;

  if (echec) {
    return (
      <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 14, padding: "48px 32px", textAlign: "center" }}>
        <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text)", marginBottom: 8 }}>{t("profil.erreur")}</p>
        <p style={{ fontSize: 14.5, color: "var(--text-muted)", marginBottom: 20 }}>{t("profil.erreurAide")}</p>
        <button
          onClick={() => window.location.reload()}
          style={{
            background: "var(--encre)", color: "var(--encre-texte)",
            fontWeight: 700, border: "none", borderRadius: 10, padding: "11px 26px",
            fontSize: 14, cursor: "pointer",
          }}
        >
          {t("profil.reessayer")}
        </button>
      </div>
    );
  }

  const profile = d?.profile ?? null;
  const recentes = d?.recentes ?? [];
  const adsActives = d?.adsActives ?? 0;
  const displayName = profile?.full_name || profile?.username || "Workie User";
  const memberSince = d?.creeLe
    ? new Date(d.creeLe).toLocaleDateString(LOCALE_INTL[langue], { month: "long", year: "numeric" })
    : "—";
  // Le fondu ne se joue que si les données ont dû être attendues. Il se jouait
  // auparavant à chaque visite, mémoire comprise : la classe était présente dès
  // le premier rendu, donc l'animation partait même quand le contenu était déjà
  // là. La page paraissait charger alors qu'elle n'avait rien à charger — c'est
  // précisément l'impression qu'on cherchait à supprimer.
  const anime = d !== null && attendu;

  // Deux tuiles au plus, et seulement ce sur quoi on peut agir.
  //
  // « 176 entreprises consultées » est un chiffre qui ne mène à rien : on ne
  // le vise pas, on n'en fait rien, il ne dit même pas lesquelles. La liste
  // juste en dessous, elle, les nomme et y ramène.
  //
  // Les campagnes s'affichent toujours, même à 0 (choix de Luc).
  const tuiles: { Icone: typeof Flame; value: string; label: string; color: string; href: string | null }[] = [
    { Icone: Flame, value: d ? String(d.favCount) : "—", label: t("profil.sauvegardees"), color: "#f97316", href: "/favorites" },
    // Toujours affichée, même à 0 : demandé par Luc le 2026-11-15. La tuile
    // sert aussi de porte vers la régie, sur mobile comme sur ordinateur.
    { Icone: Megaphone, value: d ? String(adsActives) : "—", label: t("profil.campagnesActives", { n: adsActives }), color: "#8b5cf6", href: "/profile/ads" },
  ];

  return (
    <>
    {!monte && <div className="profil-si-visiteur"><ProfilVisiteur /></div>}
    <div className={!monte ? "profil-si-compte" : anime ? "apparition" : undefined}>
      {/* ── Header ── */}
      <div className="profile-header" style={{
        position: "relative",
        borderRadius: 16,
        overflow: "hidden",
        marginBottom: 20,
        border: "1px solid var(--border)",
        background: "var(--surface)",
      }}>
        {/* Panneau sombre du nom.

            Le mot « Workie » y figurait en filigrane, sur quatre-vingt-seize
            pixels et dans l'ancien logotype en gras extreme. Deux raisons de
            le retirer : ce lettrage n'est plus celui de la marque, et cette
            carte porte l'identite de l'utilisateur, pas la notre. Signer le
            profil de quelqu'un de son propre nom est un reflexe de
            plateforme.

            Le fond degrade cede aussi : il allait de #0d0d14 a #131320, un
            ecart qu'on ne voit pas, et un degrade invisible est un aplat qui
            coute un calcul. */}
        <div className="profil-bandeau" style={{
          position: "relative",
          padding: "32px 32px 28px",
          background: "#101319",
          overflow: "hidden",
        }}>
          {/* Filigrane du logotype.

              Il y figurait en toutes lettres dans l'ancien lettrage en gras
              extreme. C'est le nouveau trace qui reprend sa place, a encre
              claire puisque le bandeau est sombre, et a huit pour cent
              d'opacite : un filigrane se devine, il ne se lit pas, sinon il
              entre en concurrence avec le nom qu'il accompagne.

              Le mot seul, sans le symbole. Le lockup complet figure deja dans
              la barre de navigation, soixante pixels plus haut : le reprendre
              ici montrerait deux fois la meme marque sur un meme ecran. Le mot
              seul se lit comme une signature.

              Ce n'est pas un second dessin mais le meme trace, cadre autrement
              par son viewBox : aucune divergence ne peut s'installer entre les
              deux fichiers.

              Il disparait sous 700 px. Le mot mesure environ deux cent dix
              pixels de large a cette hauteur ; sur un bandeau qui en fait
              deux cent quatre-vingts, il passait derriere le nom au lieu de
              l'accompagner. Le reduire assez pour l'eviter en ferait une
              vignette illisible, et la barre de navigation porte deja la
              marque soixante pixels plus haut. */}
          {/* Seulement une fois le compte connu : affiché dans le squelette,
              il apparaissait un instant au visiteur sans compte. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {d && <img
            className="profil-filigrane"
            src="/workie-mot.svg"
            alt=""
            aria-hidden="true"
            style={{
              position: "absolute",
              right: 32, top: "50%",
              transform: "translateY(-50%)",
              height: 76, width: "auto",
              opacity: 0.08,
              pointerEvents: "none",
              userSelect: "none",
            }}
          />}
          {/* Accent line */}
          <div style={{
            width: 32, height: 3, borderRadius: 2,
            background: "var(--brand)",
            marginBottom: 14,
          }} />
          <h1 style={{
            fontSize: 28, fontWeight: 900,
            // Blanc, et non un jeton de theme : ce nom est pose sur le bandeau
            // sombre du profil, qui reste sombre en mode jour comme en mode
            // nuit. Il avait pris var(--encre-texte) par erreur lors du
            // passage des boutons a l'encre, et devenait donc noir sur noir.
            color: "#fff",
            // Resserré, mais pas au point d'avaler l'espace entre prénom et nom :
            // à -0,035 em et graisse 900, « Bernard Feran » se lisait d'un bloc.
            letterSpacing: "-0.02em",
            wordSpacing: "0.12em",
            lineHeight: 1.1,
            margin: 0,
          }}>
            {d ? displayName : <Barre l={190} h={26} clair />}
          </h1>
        </div>

        {/* L'anciennete, et rien d'autre.

            Courriel et canton figuraient ici en lecture seule, et plus bas
            dans le formulaire en champs modifiables : la meme information a
            deux endroits, dont un ou l'on ne peut rien en faire. C'est le
            formulaire qui la porte, puisqu'on y agit.

            « Membre depuis » reste : c'est le seul fait de cette carte qui ne
            se modifie pas, donc le seul qui n'a pas de champ. */}
        <div className="profil-infos">
          {d ? t("profil.membreDepuis", { date: memberSince }) : <Barre l={170} />}
        </div>
        {/* Les chiffres, dans la meme carte que le nom.

            Ils vivaient dans deux cartes flottantes posees juste dessous, avec
            leurs propres bordures et leur propre rayon : trois rectangles pour
            une seule chose, l'identite de la personne et ce qu'elle a fait.
            Un filet suffit a les separer de ce qui precede, et une cloison
            verticale a les separer entre eux. */}
        <div className="profil-chiffres">
          {tuiles.map(({ Icone, value, label, color, href }) => {
            const dedans = (
              <>
                <div className="kpi-icone" style={{ width: 40, height: 40, borderRadius: 11, background: `${color}18`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <Icone size={19} color={color} strokeWidth={1.9} aria-hidden="true" />
                </div>
                <div style={{ minWidth: 0 }}>
                  <p style={{ fontSize: 22, fontWeight: 900, color: "var(--text)", fontVariantNumeric: "tabular-nums", letterSpacing: "-0.03em", lineHeight: 1 }}>{d ? value : <Barre l={26} h={20} />}</p>
                  <p style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 4 }}>{label}</p>
                </div>
              </>
            );
            return href
              ? <Link key={label} href={href} className="profil-chiffre">{dedans}</Link>
              : <div key={label} className="profil-chiffre">{dedans}</div>;
          })}
        </div>
      </div>


      {/* ── Main grid ── */}
      <div className="profile-grid" style={{ display: "grid", gridTemplateColumns: "1fr 340px", gap: 16, alignItems: "start" }}>

        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
        {d?.pro && <CartePro pro={d.pro} />}
        {candidaturesOuvertes && d?.candidatures && <CarteCandidatures c={d.candidatures} />}
        {/* Reprendre où l'on en était.
            « Mes avis » occupait cette place. En retirant les avis, la page se
            vidait de sa seule colonne de gauche : elle porte désormais ce que
            la personne a réellement fait sur le site, ses dernières fiches
            ouvertes, avec de quoi y retourner d'un clic. */}
        <div style={{
          background: "var(--surface)", border: "1px solid var(--border)",
          borderRadius: 14, overflow: "hidden",
        }}>
          <div style={{ padding: "16px 22px", borderBottom: "1px solid var(--border)" }}>
            <p style={{ fontSize: 14.5, fontWeight: 700, color: "var(--text)" }}>{t("profil.reprendre")}</p>
          </div>

          {!d ? (
            [0, 1, 2, 3].map(i => (
              <div key={i} aria-hidden="true" style={{ display: "grid", gridTemplateColumns: "56px 1fr", gap: 14, alignItems: "center", padding: "14px 22px", borderTop: "1px solid var(--border)" }}>
                <span className="profil-barre" style={{ width: 56, height: 56, borderRadius: 13 }} />
                <span style={{ display: "grid", gap: 8 }}><Barre l={`${52 - i * 6}%`} h={14} /><Barre l={`${70 - i * 5}%`} h={12} /></span>
              </div>
            ))
          ) : recentes.length === 0 ? (
            <div style={{ padding: "36px 24px", textAlign: "center" }}>
              <p style={{ fontSize: 14.5, fontWeight: 700, color: "var(--text)", marginBottom: 6 }}>{t("profil.rienEncore")}</p>
              <p style={{ fontSize: 13.5, color: "var(--text-muted)", marginBottom: 18, lineHeight: 1.6 }}>
                {t("profil.rienEncoreAide")}
              </p>
              <LienExplorer style={{
                display: "inline-block", padding: "10px 22px", borderRadius: 11,
                background: "var(--encre)", color: "var(--encre-texte)", fontWeight: 700, fontSize: 14, textDecoration: "none",
              }}>
                {t("profil.explorer")}
              </LienExplorer>
            </div>
          ) : (
            recentes.map(c => (
              <Link
                key={c.id}
                href={urlFiche(c)}
                onClick={() => noterFicheOuverte(c)}
                className="suggestion-ligne"
                style={{
                  display: "grid", gridTemplateColumns: "56px 1fr 16px", gap: 14, alignItems: "center",
                  padding: "14px 22px", borderTop: "1px solid var(--border)", textDecoration: "none",
                }}
              >
                <div style={{
                  width: 56, height: 56, borderRadius: 13, overflow: "hidden", position: "relative",
                  background: c.cover_color ?? "var(--surface3)", flexShrink: 0,
                }}>
                  <CoverImage src={c.cover_url} color={c.cover_color} sizes="56px" vignette />
                </div>
                <div style={{ minWidth: 0 }}>
                  <p style={{
                    fontSize: 15.5, fontWeight: 700, color: "var(--text)", marginBottom: 2,
                    whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                  }}>{c.name}</p>
                  <p style={{ fontSize: 13.5, color: "var(--text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {c.subsector ? `${c.subsector} · ` : ""}{c.city}
                  </p>
                </div>
                <ChevronRight size={16} color="var(--text-muted)" aria-hidden="true" />
              </Link>
            ))
          )}
        </div>
        </div>

        {/* Right column */}
        <div className="profile-sidebar" style={{ position: "sticky", top: 80, display: "flex", flexDirection: "column", gap: 16 }}>

          {/* Edit form */}
          <div style={{
            background: "var(--surface)", border: "1px solid var(--border)",
            borderRadius: 14, overflow: "hidden",
          }}>
            <div style={{ padding: "16px 22px", borderBottom: "1px solid var(--border)" }}>
              <p style={{ fontSize: 14.5, fontWeight: 700, color: "var(--text)" }}>{t("profil.modifier")}</p>
            </div>
            <div style={{ padding: 22 }}>
              {/* Monté seulement une fois les valeurs connues : le formulaire
                  initialise ses champs à la première image et ne les
                  rafraîchit pas ensuite. */}
              {d ? <ProfileForm profile={profile} email={d.email} /> : (
                <div aria-hidden="true" style={{ display: "grid", gap: 16 }}>
                  {[0, 1].map(i => <div key={i} style={{ display: "grid", gap: 8 }}><Barre l={90} h={11} /><Barre l="100%" h={46} /></div>)}
                  <Barre l="100%" h={42} /><Barre l="100%" h={44} />
                </div>
              )}
            </div>
          </div>

          {/* Réglages */}
          <div style={{
            background: "var(--surface)", border: "1px solid var(--border)",
            borderRadius: 14, overflow: "hidden",
          }}>
            <div style={{ padding: "16px 22px", borderBottom: "1px solid var(--border)" }}>
              <p style={{ fontSize: 14.5, fontWeight: 700, color: "var(--text)" }}>{t("profil.reglages")}</p>
            </div>
            <div style={{ padding: 22, display: "flex", flexDirection: "column", gap: 16 }}>
              <ThemeToggle />
              <a
                href="/api/user/export"
                download
                // Texte et non bouton : on telecharge ses donnees une fois
                // dans sa vie, et un bouton appelle le doigt.
                style={{
                  display: "inline-flex", alignItems: "center", gap: 7,
                  color: "var(--text-muted)", fontWeight: 600, fontSize: 13.5,
                  textDecoration: "none", width: "fit-content",
                }}
              >
                <Download size={15} strokeWidth={2} aria-hidden="true" />
                {/* La mention « (RGPD) » est tombée : l'icône a pris la largeur
                    qu'elle occupait, et le libellé passait sur deux lignes dans
                    une colonne de trois cent quarante pixels. C'est le sigle qui
                    part, parce qu'il nomme le règlement plutot que l'action. Ce
                    qu'on veut, c'est ses données ; sous quelle loi on y a droit
                    ne change pas le geste. */}
                {t("profil.telecharger")}
              </a>
              <div style={{ padding: "6px 0 4px" }}><ChoixLangue /></div>
              <SignOutButton />

              {/* La regie publicitaire, toujours atteignable.
                  La tuile de chiffres ne s'affiche que pour qui a deja cree
                  une campagne, ce qui est juste : un « 0 campagne » n'est pas
                  une statistique. Mais en la retirant j'avais aussi retire la
                  porte : personne ne pouvait plus arriver a la regie depuis
                  son profil. Elle est ici, comme un reglage du compte. */}
              <Link
                href="/profile/ads"
                style={{
                  display: "inline-flex", alignItems: "center", gap: 7,
                  color: "var(--text-muted)", fontWeight: 600, fontSize: 13.5,
                  textDecoration: "none", width: "fit-content",
                }}
              >
                <Megaphone size={15} strokeWidth={2} aria-hidden="true" />
                {t("profil.mesPublicites")}
              </Link>

              <Link href="/ranking" style={{ display: "inline-flex", alignItems: "center", gap: 7, color: "var(--text-muted)", fontWeight: 600, fontSize: 13.5, textDecoration: "none", width: "fit-content" }}>
                <TrendingUp size={15} strokeWidth={2} aria-hidden="true" />
                {t("profil.classement")}
              </Link>

              {/* Porte vers l'offre entreprise, rangée dans les réglages : un
                  candidat ne la croise pas, une RH la trouve. */}
              {(profile as { claimed_company_id?: string | null } | null)?.claimed_company_id ? (
                <Link href="/espace-entreprise" style={{ display: "inline-flex", alignItems: "center", gap: 7, color: "var(--text-muted)", fontWeight: 600, fontSize: 13.5, textDecoration: "none", width: "fit-content" }}>
                  <Building2 size={15} strokeWidth={2} aria-hidden="true" />
                  {t("profil.espaceEntreprise")}
                </Link>
              ) : revendicationOuverte ? (
                <Link href="/pour-les-entreprises" style={{ display: "inline-flex", alignItems: "center", gap: 7, color: "var(--text-muted)", fontWeight: 600, fontSize: 13.5, textDecoration: "none", width: "fit-content" }}>
                  <Building2 size={15} strokeWidth={2} aria-hidden="true" />
                  {t("profil.representez")}
                </Link>
              ) : null}

              {/* Les pages legales, ici plutot qu'en pied de chaque ecran.
                  Elles s'adressent a quelqu'un qui se renseigne sur le site,
                  pas a quelqu'un qui le parcourt : on les cherche une fois, et
                  on les cherche dans ses reglages. */}
              <div style={{
                display: "flex", flexWrap: "wrap", gap: "6px 14px",
                paddingTop: 16, borderTop: "1px solid var(--border)",
              }}>
                {[
                  { href: "/cgu", label: "CGU" },
                  { href: "/confidentialite", label: t("profil.confidentialite") },
                  { href: "/mentions-legales", label: t("profil.mentions") },
                ].map(({ href, label }) => (
                  <Link key={href} href={href} style={{ fontSize: 12.5, color: "var(--text-muted)", textDecoration: "none" }}>
                    {label}
                  </Link>
                ))}
                <a href="mailto:contact@workie.ch" style={{ fontSize: 12.5, color: "var(--text-muted)", textDecoration: "none" }}>{t("profil.contact")}</a>
                {/* En bas, en gris, comme les pages légales : on la trouve
                    quand on la cherche, elle n'attire pas l'oeil. */}
                <DeleteAccountButton />
              </div>
            </div>
          </div>

        </div>

      </div>
    </div>
    </>
  );
}


/** « +41799343472 » → « +41 79 934 34 72 ». Tout autre format reste tel quel. */
function telSuisse(n: string | null): string | null {
  if (!n) return n;
  const m = n.replace(/[\s.\-()]/g, "").match(/^(?:\+41|0041|0)(\d{2})(\d{3})(\d{2})(\d{2})$/);
  return m ? `+41 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : n;
}

/** Les informations de la demande de gestion, en lecture seule. */
/** Ses candidatures : n'existe qu'après la première, en tête du profil. */
function CarteCandidatures({ c }: { c: NonNullable<Donnees["candidatures"]> }) {
  const t = useT();
  return (
    <Link href="/mes-candidatures" className="carte-espace carte-cand">
      <span className="carte-cand-icone" aria-hidden="true"><FileText size={18} /></span>
      <span style={{ minWidth: 0, flex: 1, display: "grid", gap: 3 }}>
        <span style={{ fontSize: 15, fontWeight: 750, color: "var(--text)" }}>{t("cand.mesTitre")}</span>
        <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
          {t("profil.candTotal", { n: c.total })}{c.enCours > 0 ? ` · ${t("profil.candEnCours", { n: c.enCours })}` : ""}
        </span>
        {c.poste && (
          <span style={{ fontSize: 13, color: "var(--text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {t("profil.candDerniere", { poste: c.poste, entreprise: c.entreprise })} · <strong style={{ color: "var(--text)", fontWeight: 650 }}>{t(`cand.etape_${c.etape}` as "cand.etape_recue")}</strong>
          </span>
        )}
      </span>
      <ChevronRight size={18} aria-hidden="true" style={{ color: "var(--text-muted)", flexShrink: 0 }} />
      <style>{`
        .carte-cand { display: flex; align-items: center; gap: 14px; padding: 16px 18px; text-decoration: none; min-height: 48px; }
        .carte-cand:hover { border-color: color-mix(in srgb, var(--brand) 40%, var(--border)); }
        .carte-cand-icone { width: 40px; height: 40px; border-radius: 11px; display: grid; place-items: center; flex-shrink: 0; background: color-mix(in srgb, var(--brand) 12%, transparent); color: var(--brand); }
      `}</style>
    </Link>
  );
}

function CartePro({ pro }: { pro: NonNullable<Donnees["pro"]> }) {
  const t = useT();
  const lignes = [
    { label: t("profil.proNom"), valeur: [pro.prenom, pro.nom].filter(Boolean).join(" ") },
    { label: t("profil.proFonction"), valeur: pro.fonction },
    { label: t("profil.proEmail"), valeur: pro.email },
    { label: t("profil.proTel"), valeur: telSuisse(pro.telephone) },
  ].filter(l => l.valeur);
  return (
    <section className="carte-espace">
      <div className="carte-titre">
        <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}><Building2 size={16} aria-hidden="true" /> {t("profil.proTitre")}</h2>
        <Link href="/espace-entreprise" className="btn btn-clair btn-sm">{t("profil.proOuvrir")} <ChevronRight size={14} aria-hidden="true" /></Link>
      </div>
      <div style={{ padding: "14px 22px 4px" }}>
        <p style={{ fontSize: 17, fontWeight: 800, letterSpacing: "-0.01em", color: "var(--text)" }}>{pro.entreprise}</p>
      </div>
      <dl className="liste-pro">
        {lignes.map(l => (
          <div key={l.label}>
            <dt>{l.label}</dt>
            <dd><Lock size={12} aria-hidden="true" /> {l.valeur}</dd>
          </div>
        ))}
      </dl>
      <p style={{ padding: "0 22px 16px", fontSize: 12.5, color: "var(--text-muted)", lineHeight: 1.5 }}>{t("profil.proAide")}</p>
    </section>
  );
}
