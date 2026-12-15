import Link from "next/link";
import { ImagePlus, PenLine, Briefcase, ArrowRight, ExternalLink } from "lucide-react";
import type { FicheGeree } from "@/lib/actions/espaceEntreprise";
import { tServeur } from "@/i18n/page";
import { urlFiche } from "@/lib/urlFiche";

/**
 * Première arrivée dans l'espace, juste après le paiement (?bienvenue=1, aussi
 * le lien de l'e-mail de confirmation) : trois gestes qui rendent la fiche
 * attirante, chacun menant à l'endroit où le faire.
 */
export async function Bienvenue({ c }: { c: FicheGeree }) {
  const t = await tServeur();
  const etapes = [
    { I: ImagePlus, t: t("espace.bienvenue1"), href: "/espace-entreprise/fiche", fait: !!c.cover_url && !!c.logo_url },
    { I: PenLine, t: t("espace.bienvenue2"), href: "/espace-entreprise/fiche", fait: (c.description ?? "").trim().length >= 200 },
    { I: Briefcase, t: t("espace.bienvenue3"), href: "/espace-entreprise/offres", fait: false },
  ];
  return (
    <section className="carte-espace" style={{ borderColor: "color-mix(in srgb, var(--brand) 40%, var(--border))" }}>
      <div style={{ padding: "22px 22px 8px" }}>
        <h2 style={{ fontSize: 20, fontWeight: 800, letterSpacing: "-0.02em", textWrap: "balance" }}>{t("espace.bienvenueTitre", { nom: c.name })}</h2>
        <p style={{ fontSize: 14.5, color: "var(--text-muted)", marginTop: 6 }}>{t("espace.bienvenueTexte")}</p>
      </div>
      <ol style={{ listStyle: "none", margin: 0, padding: "8px 12px 12px", display: "grid", gap: 6 }}>
        {etapes.map(({ I, t: texte, href, fait }) => (
          <li key={texte}>
            <Link href={href} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 10px", borderRadius: 12, color: "var(--text)", textDecoration: "none", background: "var(--surface2)", opacity: fait ? 0.6 : 1 }}>
              <I size={19} color="var(--brand)" aria-hidden="true" style={{ flexShrink: 0 }} />
              <span style={{ flex: 1, fontWeight: 650, fontSize: 14.5, textDecoration: fait ? "line-through" : "none" }}>{texte}</span>
              <ArrowRight size={15} color="var(--text-muted)" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ol>
      <div style={{ padding: "0 22px 18px" }}>
        <Link href={urlFiche(c)} style={{ fontSize: 13.5, fontWeight: 700, color: "var(--brand)", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6 }}>
          {t("espace.voirFiche")} <ExternalLink size={14} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
