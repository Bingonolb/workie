"use client";

import { cheminSansLangue } from "@/i18n/chemin";
import { useT } from "@/i18n/FournisseurLangue";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { TrendingUp } from "lucide-react";

const CARRE: React.CSSProperties = {
  display: "flex", alignItems: "center", justifyContent: "center",
  width: 40, height: 40, borderRadius: 10,
  border: "1px solid var(--border2)",
  color: "var(--text)", cursor: "pointer",
};

/** Accès au classement, en haut à droite. */
export function ClassementBouton() {
  const t = useT();
  const actif = cheminSansLangue(usePathname()).startsWith("/ranking");
  return (
    <Link href="/ranking" aria-label={t("menu.classement")} title={t("menu.classement")}
      aria-current={actif ? "page" : undefined}
      style={{ ...CARRE, background: actif ? "var(--surface3, var(--surface2))" : "var(--surface2)", textDecoration: "none" }}>
      <TrendingUp size={20} strokeWidth={actif ? 2.5 : 2} aria-hidden="true" />
    </Link>
  );
}
