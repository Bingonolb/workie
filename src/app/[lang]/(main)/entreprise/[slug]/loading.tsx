"use client";

import { usePathname } from "next/navigation";
import { cheminSansLangue } from "@/i18n/chemin";
import { ficheOuverte } from "@/lib/ficheOuverte";
import { CoverImage } from "@/components/CoverImage";

/**
 * L'attente d'une fiche : la même page, avec ce qu'on sait déjà.
 *
 * Mêmes conteneurs que la fiche (bandeau, colonnes, offres d'abord sur
 * téléphone) : rien ne saute quand elle arrive.
 */
export default function Loading() {
  const connue = ficheOuverte(cheminSansLangue(usePathname()));
  const barre = (l: string, h = 14) => <span className="profil-barre" style={{ width: l, height: h }} />;
  const bloc = (lignes: number) => (
    <div className="bloc-offres">
      <div className="bloc-offres-tete">{barre("46%", 18)}</div>
      {Array.from({ length: lignes }, (_, i) => (
        <div key={i} style={{ display: "grid", gap: 8, padding: "15px 20px", borderTop: "1px solid var(--border)" }}>
          {barre(`${72 - (i % 3) * 9}%`)}{barre("34%", 11)}
        </div>
      ))}
    </div>
  );
  return (
    <div className="page-root" aria-busy="true">
      <div className="hero-cover" style={{ background: connue?.couleur ?? "var(--surface3)" }}>
        {connue?.photo && <CoverImage src={connue.photo} color={connue.couleur} sizes="100vw" priority />}
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, rgba(13,13,19,0.65) 0%, rgba(13,13,19,0) 40%, rgba(13,13,19,0) 50%, rgba(13,13,19,0.92) 100%)" }} />
        {connue && (
          <div className="company-hero-bottom" style={{ position: "absolute", bottom: 24, left: 0, right: 0 }}>
            <div className="company-hero-inner" style={{ maxWidth: 900, margin: "0 auto", padding: "0 28px" }}>
              <p className="company-hero-title" style={{ fontSize: 30, fontWeight: 900, color: "#fff", letterSpacing: "-0.03em", margin: 0 }}>{connue.nom}</p>
            </div>
          </div>
        )}
      </div>
      <main className="page-main-sm">
        <div className="fiche-attente" aria-hidden="true">
          <div>{bloc(4)}</div>
          <div>{bloc(3)}</div>
        </div>
      </main>
      <style>{`
        .fiche-attente { display: grid; grid-template-columns: 1fr 340px; gap: 28px; align-items: start; }
        @media (max-width: 700px) { .fiche-attente { grid-template-columns: 1fr; gap: 20px; } }
      `}</style>
    </div>
  );
}
