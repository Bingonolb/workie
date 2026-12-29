"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, X, Pencil, ExternalLink, ChevronRight } from "lucide-react";
import type { CompanyAdmin } from "@/lib/types";
import { lieuAffiche } from "@/lib/types";
import { largeurCouverture } from "@/lib/coverUrl";
import { urlFiche } from "@/lib/urlFiche";

export function AdminCompanyList({ companies }: { companies: CompanyAdmin[] }) {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [secteursOuverts, setSecteursOuverts] = useState<Set<string>>(new Set());
  const basculerSecteur = (secteur: string) =>
    setSecteursOuverts(prec => {
      const suivant = new Set(prec);
      if (suivant.has(secteur)) suivant.delete(secteur); else suivant.add(secteur);
      return suivant;
    });
  const wrapperRef = useRef<HTMLDivElement>(null);

  const q = input.trim().toLowerCase();

  const filtered = q
    ? companies.filter(c => c.name.toLowerCase().includes(q))
    : companies;

  const suggestions = q
    ? companies
        .filter(c => c.name.toLowerCase().includes(q))
        .slice(0, 6)
    : [];

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const bySector = filtered.reduce<Record<string, CompanyAdmin[]>>((acc, c) => {
    (acc[c.sector] ??= []).push(c);
    return acc;
  }, {});

  return (
    <>
      {/* Search bar */}
      <div ref={wrapperRef} style={{ position: "relative", maxWidth: 480, marginBottom: 28 }}>
        <div style={{
          display: "flex", alignItems: "center", gap: 8,
          background: "var(--surface)", border: "1px solid var(--border2)",
          borderRadius: showSuggestions && suggestions.length > 0 ? "12px 12px 0 0" : 12,
          padding: "10px 14px 10px 42px", position: "relative",
        }}
          onClick={() => (wrapperRef.current?.querySelector("input") as HTMLInputElement)?.focus()}
        >
          <Search size={16} style={{ position: "absolute", left: 14, color: "var(--text-muted)" }} />
          <input
            value={input}
            onChange={e => { setInput(e.target.value); setShowSuggestions(true); }}
            onFocus={() => setShowSuggestions(true)}
            onKeyDown={e => {
              if (e.key === "Escape") { setShowSuggestions(false); }
              if (e.key === "Enter" && suggestions.length > 0) {
                router.push(`/admin/company/${suggestions[0].id}`);
                setShowSuggestions(false);
              }
            }}
            placeholder="Rechercher une entreprise…"
            style={{
              flex: 1, background: "transparent", border: "none",
              fontSize: 14, color: "var(--text)", outline: "none",
            }}
          />
          {input && (
            <button
              onMouseDown={e => { e.preventDefault(); setInput(""); setShowSuggestions(false); }}
              style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", display: "flex", padding: 0 }}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Suggestions dropdown */}
        {showSuggestions && suggestions.length > 0 && (
          <div style={{
            position: "absolute", top: "100%", left: 0, right: 0,
            background: "var(--surface)", border: "1px solid var(--border2)",
            borderTop: "none", borderRadius: "0 0 12px 12px",
            zIndex: 50, overflow: "hidden",
            boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
          }}>
            {suggestions.map((c, i) => (
              <button
                key={c.id}
                onMouseDown={() => { router.push(`/admin/company/${c.id}`); setShowSuggestions(false); }}
                style={{
                  width: "100%", textAlign: "left", padding: "10px 16px 10px 42px",
                  background: "transparent", border: "none", color: "var(--text)",
                  fontSize: 14, cursor: "pointer",
                  borderTop: i > 0 ? "1px solid var(--border)" : "none",
                  display: "flex", alignItems: "center", gap: 10,
                }}
                onMouseEnter={e => (e.currentTarget.style.background = "var(--surface2)")}
                onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
              >
                <Search size={13} style={{ color: "var(--text-muted)", flexShrink: 0, marginLeft: -26 }} />
                <span style={{ flex: 1 }}>{c.name}</span>
                <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{c.city} · {c.sector}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Result count when filtering */}
      {q && (
        <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 16 }}>
          {filtered.length} résultat{filtered.length !== 1 ? "s" : ""} pour &ldquo;{input}&rdquo;
        </p>
      )}

      {/* Secteurs repliés par défaut.
          Sans recherche, la page rendait les 1032 entreprises d'un coup, et
          autant de balises image demandant la couverture en pleine résolution
          pour une vignette de 48 px. D'où une page lente à ouvrir et saccadée
          au défilement, surtout au téléphone.
          On n'ouvre qu'un secteur à la fois, et une recherche ouvre d'office
          ceux qui contiennent un résultat. */}
      {Object.entries(bySector).sort(([a], [b]) => a.localeCompare(b)).map(([sector, sectorCompanies]) => {
        const ouvert = q.length > 0 || secteursOuverts.has(sector);
        return (
        <div key={sector} style={{ marginBottom: 14 }}>
          <button
            type="button"
            onClick={() => basculerSecteur(sector)}
            aria-expanded={ouvert}
            style={{
              display: "flex", alignItems: "center", gap: 10, width: "100%",
              padding: "14px 16px", minHeight: 52,
              background: "var(--surface)", border: "1px solid var(--border)",
              borderRadius: ouvert ? "14px 14px 0 0" : 14,
              cursor: "pointer", textAlign: "left", color: "var(--text)",
            }}
          >
            <ChevronRight
              size={16}
              aria-hidden="true"
              style={{ flexShrink: 0, color: "var(--text-muted)", transform: ouvert ? "rotate(90deg)" : "none", transition: "transform 0.18s" }}
            />
            <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 700, letterSpacing: "0.02em" }}>{sector}</span>
            <span style={{ flexShrink: 0, fontSize: 12, fontWeight: 700, color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
              {sectorCompanies.length}
            </span>
          </button>

          {ouvert && (
          <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderTop: "none", borderRadius: "0 0 14px 14px", overflow: "hidden" }}>
            {sectorCompanies.map((c, i) => (
              <div key={c.id} className="admin-rangee" onClick={() => router.push(`/admin/company/${c.id}`)} style={{
                borderBottom: i < sectorCompanies.length - 1 ? "1px solid var(--border)" : "none",
                cursor: "pointer", transition: "background 0.15s",
              }}
                onMouseEnter={e => (e.currentTarget.style.background = "rgba(255,255,255,0.03)")}
                onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
              >
                {/* Vignette : demandée en 120 px de large, pas en pleine
                    résolution, et chargée seulement à l'approche de l'écran. */}
                <div className="admin-vignette">
                  {c.cover_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={largeurCouverture(c.cover_url, 120)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                    />
                  )}
                </div>

                <div className="admin-identite">
                  <p style={{ fontSize: 14.5, fontWeight: 700, color: "var(--text)", lineHeight: 1.3 }}>{c.name}</p>
                  <p style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 3 }}>
                    {lieuAffiche(c.city, c.canton)}{c.employee_range ? ` · ${c.employee_range} emp.` : ""}
                  </p>
                </div>

                <div className="admin-etat">
                  <span style={{ fontSize: 13, color: "#f59e0b", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                    ★ {Number(c.avg_rating).toFixed(1)}
                  </span>
                  <span style={{
                    fontSize: 11, fontWeight: 600, padding: "3px 10px", borderRadius: 20,
                    background: c.is_verified ? "rgba(16,185,129,0.12)" : "var(--surface2)",
                    color: c.is_verified ? "#10b981" : "var(--text-muted)",
                    border: c.is_verified ? "1px solid rgba(16,185,129,0.3)" : "1px solid var(--border)",
                    whiteSpace: "nowrap",
                  }}>
                    {c.is_verified ? "✓ Vérifié" : "Non vérifié"}
                  </span>
                </div>

                <div className="admin-actions" onClick={e => e.stopPropagation()}>
                  <Link href={`/admin/company/${c.id}`} className="admin-bouton-modifier">
                    <Pencil size={13} aria-hidden="true" /> Modifier
                  </Link>
                  <Link href={urlFiche(c)} target="_blank" aria-label="Voir la page publique" className="admin-bouton-voir">
                    <ExternalLink size={14} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
          )}
        </div>
        );
      })}

      {filtered.length === 0 && (
        <div style={{ textAlign: "center", padding: "60px 0", color: "var(--text-muted)", fontSize: 14 }}>
          Aucune entreprise ne correspond à &ldquo;{input}&rdquo;
        </div>
      )}
    </>
  );
}
