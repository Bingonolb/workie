import Link from "next/link";

/**
 * Une longue liste de liens (métiers, cantons, villes) en colonnes alignées :
 * le nom à gauche, le nombre d'offres à droite. Des pastilles de toutes les
 * largeurs obligeaient à lire chaque ligne en entier ; ici l'œil descend.
 */
export function ColonnesLiens({ liens }: { liens: { href: string; label: string; n: number }[] }) {
  return (
    <ul className="colonnes-liens">
      <style>{`
        .colonnes-liens { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); column-gap: 32px; }
        .colonnes-liens a { display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 44px; border-bottom: 1px solid var(--border);
          font-size: 14.5px; font-weight: 550; line-height: 1.3; color: var(--text); text-decoration: none; }
        .colonnes-liens a:hover > :first-child { text-decoration: underline; text-underline-offset: 3px; }
        .colonnes-liens a:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
        .colonnes-liens-n { flex: none; font-size: 13.5px; font-weight: 500; color: var(--text-muted); font-variant-numeric: tabular-nums; }
        @media (max-width: 640px) { .colonnes-liens { grid-template-columns: 1fr; } .colonnes-liens a { min-height: 48px; font-size: 15px; } }
      `}</style>
      {liens.map(l => (
        <li key={l.href}>
          <Link href={l.href} prefetch={false}>
            <span>{l.label}</span>
            {l.n > 0 && <span className="colonnes-liens-n">{l.n}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
