"use client";

import { cheminSansLangue } from "@/i18n/chemin";
import { useT } from "@/i18n/FournisseurLangue";
import Link from "next/link";
import { lienExplorer } from "@/lib/filtresExplorer";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Compass, Flame, User, Layers, Building2 } from "lucide-react";
import { Suspense } from "react";

function NavLinksInner({ entreprise = false }: { entreprise?: boolean }) {
  const t = useT();
  const router = useRouter();
  const pathname = cheminSansLangue(usePathname());
  const searchParams = useSearchParams();
  const isSwipe = pathname === "/explore" && searchParams.get("view") === "swipe";

  const LINKS = [
    { href: "/explore",            label: t("menu.explorer"), icon: <Compass size={15} aria-hidden="true" />, active: pathname === "/explore" && !isSwipe },
    { href: "/explore?view=swipe", label: t("menu.swipe"), icon: <Layers  size={15} aria-hidden="true" />, active: isSwipe },
    { href: "/favorites",          label: t("menu.favoris"), icon: <Flame   size={15} aria-hidden="true" />, active: pathname.startsWith("/favorites") },
  ];
  // Pour un compte entreprise, l'espace entreprise prend la place du profil :
  // c'est là qu'il travaille. Le profil passe dans la pastille de droite.
  const sansLangue = pathname;
  const PROFIL = entreprise
    ? { href: "/espace-entreprise", label: t("menu.entreprise"), icon: <Building2 size={15} aria-hidden="true" />, active: sansLangue.startsWith("/espace-entreprise") }
    : { href: "/profile", label: t("menu.profil"), icon: <User size={15} aria-hidden="true" />, active: sansLangue.startsWith("/profile") };
  const style = (active: boolean): React.CSSProperties => ({
    display: "flex", alignItems: "center", gap: 5,
    padding: "8px 10px", borderRadius: 8,
    fontSize: 13, fontWeight: active ? 700 : 500,
    color: active ? "var(--text)" : "var(--text-muted)",
    background: active ? "var(--surface2)" : "transparent",
    textDecoration: "none", transition: "all 0.15s",
    minWidth: 40, justifyContent: "center",
    border: "none", cursor: "pointer", fontFamily: "inherit",
  });

  // Explorer et Swipe reviennent avec les filtres de la visite : passer par ses
  // favoris ou son profil n'efface rien (voir filtresExplorer).
  const handleClick = (href: string, active: boolean) => (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    if (active) { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    if (!href.startsWith("/explore")) return;
    e.preventDefault();
    const vue = href.includes("swipe") ? "swipe" : "grid";
    if (pathname === "/explore") {
      window.dispatchEvent(new CustomEvent("workie:view", { detail: vue }));
      window.history.pushState({}, "", lienExplorer(vue));
    } else router.push(lienExplorer(vue));
  };

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 1 }}>
      {LINKS.map(({ href, icon, label, active }) => (
        <Link key={href} href={href} title={label} aria-current={active ? "page" : undefined}
          onClick={handleClick(href, active)}
          style={style(active)}>
          {icon} <span className="nav-label">{label}</span>
        </Link>
      ))}
      <Link href={PROFIL.href} title={PROFIL.label} aria-current={PROFIL.active ? "page" : undefined}
        onClick={handleClick(PROFIL.href, PROFIL.active)} style={style(PROFIL.active)}>
        {PROFIL.icon} <span className="nav-label">{PROFIL.label}</span>
      </Link>
    </div>
  );
}

export function NavLinks({ entreprise = false }: { entreprise?: boolean }) {
  return (
    <Suspense fallback={null}>
      <NavLinksInner entreprise={entreprise} />
    </Suspense>
  );
}
