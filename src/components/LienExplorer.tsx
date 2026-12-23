"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { lienExplorer } from "@/lib/filtresExplorer";

/**
 * Un lien vers Explorer qui retrouve les filtres de la visite. L'adresse
 * affichée reste « /explore » (page rendue une fois pour tous) ; les réglages
 * ne sont relus qu'au clic.
 */
export function LienExplorer({ liste, onClick, children, ...reste }: Omit<React.ComponentProps<typeof Link>, "href"> & { liste?: "entreprises" | "offres" }) {
  const router = useRouter();
  return (
    <Link
      {...reste}
      href={liste === "offres" ? "/explore?vue=offres" : "/explore"}
      onClick={e => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        router.push(lienExplorer("grid", liste));
      }}
    >
      {children}
    </Link>
  );
}
