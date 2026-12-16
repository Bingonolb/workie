"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { Logo } from "@/components/Logo";
import { cheminSansLangue } from "@/i18n/chemin";
import { candidaturesOuvertes } from "@/lib/ouverture";

/**
 * L'en-tête commun à toutes les pages d'administration.
 *
 * Avant, chaque page avait le sien : la barre du site avec ses menus de
 * candidat (et, sur téléphone, la barre du bas « Explorer, Swipe… » collée
 * sous le bouton Enregistrer), ou rien du tout, et un lien de retour
 * différent à chaque fois. Ici, une seule barre, et des onglets pour passer
 * d'une section à l'autre sans repasser par l'accueil de l'admin.
 */
const ONGLETS = [
  { href: "/admin", libelle: "Entreprises", actif: (p: string) => p === "/admin" || p.startsWith("/admin/company") },
  ...(candidaturesOuvertes ? [{ href: "/admin/pro-max", libelle: "Pro Max", actif: (p: string) => p.startsWith("/admin/pro-max") }] : []),
  { href: "/admin/revendications", libelle: "Demandes", actif: (p: string) => p.startsWith("/admin/revendications") },
  { href: "/admin/utilisateurs", libelle: "Utilisateurs", actif: (p: string) => p.startsWith("/admin/utilisateurs") },
  { href: "/admin/signalements", libelle: "Signalements", actif: (p: string) => p.startsWith("/admin/signalements") },
  { href: "/admin/ads", libelle: "Publicités", actif: (p: string) => p.startsWith("/admin/ads") },
  { href: "/admin/journal", libelle: "Journal", actif: (p: string) => p.startsWith("/admin/journal") },
];

export function AdminBarre() {
  const chemin = cheminSansLangue(usePathname());
  return (
    <header className="admin-barre">
      <div className="admin-barre-haut">
        <Link href="/admin" className="admin-marque" aria-label="Accueil de l'administration">
          <Logo taille={26} />
          <span className="admin-etiquette">Admin</span>
        </Link>
        <Link href="/" className="admin-voir-site">
          Voir le site <ExternalLink size={13} aria-hidden="true" />
        </Link>
      </div>
      <nav className="admin-onglets" aria-label="Sections de l'administration">
        {ONGLETS.map(o => {
          const actif = o.actif(chemin);
          return (
            <Link key={o.href} href={o.href} className={actif ? "admin-onglet actif" : "admin-onglet"} aria-current={actif ? "page" : undefined}>
              {o.libelle}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
