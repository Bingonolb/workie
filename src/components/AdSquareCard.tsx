"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ExternalLink } from "lucide-react";
import { trackAdImpression, trackAdClick } from "@/lib/actions/ads";
import { ReportButton } from "@/components/ReportButton";
import { useT } from "@/i18n/FournisseurLangue";
import type { PublicAdCampaign } from "@/lib/actions/ads";

// Max times a given ad can appear per session before hiding itself entirely
const FREQ_CAP = 4;

function getFreqCount(campaignId: string): number {
  try { return parseInt(sessionStorage.getItem(`ad_freq_${campaignId}`) ?? "0", 10); }
  catch { return 0; }
}

function incrementFreqCap(campaignId: string) {
  try {
    const key = `ad_freq_${campaignId}`;
    sessionStorage.setItem(key, String(getFreqCount(campaignId) + 1));
  } catch { /* */ }
}

/**
 * Retire l'annonce pour le reste de la session.
 *
 * Le plafond de fréquence sert déjà à ne plus montrer une annonce vue deux
 * fois : le signalement s'y branche plutôt que d'inventer un second mécanisme.
 * Le geste vaut donc aussi pour les autres pages, et pas seulement pour la
 * carte qu'on avait sous les yeux.
 */
function masquerPourLaSession(campaignId: string) {
  try { sessionStorage.setItem(`ad_signalee_${campaignId}`, "1"); }
  catch { /* */ }
}

/**
 * Les annonces encore à montrer dans cette session (plafond de fréquence).
 * À appliquer AVANT de placer les annonces dans la grille : une carte qui se
 * retirait d'elle-même laissait une case vide et décalait toute la rangée.
 */
export function pubsDisponibles<P extends { id: string }>(pubs: P[]): P[] {
  if (typeof window === "undefined") return [];
  // Une annonce signalée par le visiteur ne revient jamais dans la session.
  const signalee = (id: string) => { try { return sessionStorage.getItem(`ad_signalee_${id}`) === "1"; } catch { return false; } };
  const nonSignalees = pubs.filter(p => !signalee(p.id));
  const fraiches = nonSignalees.filter(p => getFreqCount(p.id) < FREQ_CAP);
  // Toutes vues assez souvent : on continue de les faire tourner plutôt que de
  // ne plus rien montrer (avec 3 annonces et un plafond de 2, un visiteur ne
  // voyait plus aucune publicité après six affichages).
  return fraiches.length > 0 ? fraiches : nonSignalees;
}

export function AdSquareCard({ ad, onMasquee }: { ad: PublicAdCampaign; onMasquee?: (id: string) => void }) {
  const t = useT();
  const cardRef = useRef<HTMLAnchorElement>(null);
  // Le plafond de frequence est lu au premier rendu, et non dans un effet.
  //
  // Dans un effet, la carte n'existait pas au premier rendu puis apparaissait
  // juste apres, ce qui poussait vers le bas toutes les cartes suivantes de la
  // grille. La lecture peut se faire tout de suite : la page ne rend aucune
  // publicite cote serveur, donc ce composant n'est monte que dans le
  // navigateur, ou sessionStorage est disponible.
  // Le plafond est appliqué par la grille avant le placement (pubsDisponibles) :
  // une fois posée, la carte reste affichée jusqu'au prochain chargement.
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (!visible) return;
    const el = cardRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          incrementFreqCap(ad.id);
          trackAdImpression(ad.id);
        }
      },
      { threshold: 0.5 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, ad.id]);

  // Plafond atteint, ou annonce signalée : la carte ne prend aucune place.
  if (!visible) return null;

  return (
    <div style={{ position: "relative", display: "flex" }}>
    <a
      ref={cardRef}
      href={ad.cta_url}
      target="_blank"
      rel="noopener noreferrer sponsored"
      aria-label={`Publicité : ${ad.headline}`}
      onClick={() => trackAdClick(ad.id)}
      className="company-card"
      style={{
        flex: 1, minWidth: 0,
        // Même enveloppe que les cartes d'entreprise : même rayon, même
        // bordure, même hauteur. Seule la pastille « Publicité » la distingue.
        background: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: 16,
        overflow: "hidden",
        position: "relative",
        display: "flex",
        flexDirection: "column",
        textDecoration: "none",
        cursor: "pointer",
      }}
    >
      {/* Photo : même hauteur que la couverture d'une fiche, titre posé
          dessus comme le nom d'une entreprise. */}
      <div className="card-cover carte-sponsor-visuel" style={{ height: 210, position: "relative", overflow: "hidden", flexShrink: 0, background: "var(--surface2)" }}>
        <Image
          src={ad.image_url}
          alt=""
          fill
          // La carte fait environ 360 px de large, le double en haute densité.
          sizes="(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 400px"
          quality={88}
          style={{ objectFit: "cover" }}
        />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, rgba(0,0,0,0.25) 0%, transparent 35%, transparent 45%, rgba(0,0,0,0.78) 100%)" }} />
        <span style={{
          position: "absolute", top: 12, left: 12, zIndex: 2,
          background: "rgba(0,0,0,0.38)", backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)",
          border: "1px solid rgba(255,255,255,0.18)",
          borderRadius: 50, padding: "2px 8px",
          fontSize: 10, fontWeight: 600, color: "rgba(255,255,255,0.88)", letterSpacing: "0.06em", textTransform: "uppercase",
        }}>
          {t("pubForm.sponsorise")}
        </span>
        <p className="card-company-name" style={{
          position: "absolute", left: 16, right: 16, bottom: 14,
          fontSize: 17.5, fontWeight: 700, color: "#fff", lineHeight: 1.25,
          textShadow: "0 1px 3px rgba(0,0,0,0.45)",
          display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden",
        } as React.CSSProperties}>
          {ad.headline}
        </p>
      </div>

      {/* Corps : mêmes tailles que la carte d'entreprise (texte 14 px sur
          deux lignes, ligne du bas en 13,5 px). */}
      {/* Hauteur totale identique à la carte d'entreprise (16 + 45 + 14 + 20
          + 18) : le bouton fait 32 px, les marges cèdent 12 px. */}
      <div style={{ padding: "16px 16px 12px" }}>
        <p style={{
          fontSize: 14, color: "var(--text-sub)", lineHeight: 1.62,
          marginBottom: 8, minHeight: 45,
          display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden",
        } as React.CSSProperties}>
          {ad.body_text ?? ""}
        </p>
        <span className="btn-pub">
          {ad.cta_label} <ExternalLink size={13} aria-hidden="true" />
        </span>
      </div>
    </a>

      {/* Le signalement, posé sur la carte sans être dedans.
          La carte est un lien : un bouton imbriqué dans un lien est du
          balisage invalide, et son clic partirait aussi vers le site de
          l'annonceur. */}
      {/* Le drapeau seul, sans pastille sombre derrière.
          Le carré noir se voyait plus que l'annonce et coupait la photo dans
          son angle. La lisibilité sur un fond clair vient d'une ombre portée
          sur le trait, qui ne dessine aucune forme. */}
      <style>{`
        .pub-signaler svg { color: #fff !important; filter: drop-shadow(0 1px 2px rgba(0,0,0,0.55)); }
        .pub-signaler button { background: transparent !important; }
        .pub-signaler button:hover svg { color: #fca5a5 !important; }
      `}</style>
      <div className="pub-signaler" style={{ position: "absolute", top: 6, right: 6, zIndex: 3 }}>
        <ReportButton
          targetType="ad_campaign"
          targetId={ad.id}
          targetLabel={ad.headline}
          variant="icon"
          onReported={() => { masquerPourLaSession(ad.id); if (onMasquee) onMasquee(ad.id); else setVisible(false); }}
        />
      </div>
    </div>
  );
}
