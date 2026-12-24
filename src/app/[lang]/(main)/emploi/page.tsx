import type { Metadata } from "next";
import Link from "next/link";
import type { CleMessage } from "@/i18n/traduire";
import { catalogueEmploi, compteurOffres, nombre, CANTONS, type Page } from "@/lib/pagesEmploi";
import { meta } from "@/i18n/meta";
import { tServeur, langueDeLaPage } from "@/i18n/page";
import { nomSecteur } from "@/i18n/secteurs";
import { nomCanton } from "@/i18n/cantons";
import { nomVille } from "@/i18n/lieux";
import { cheminLangue } from "@/i18n/chemin";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const { total: o } = await compteurOffres();
  return meta({ titre: o > 0 ? "emploi.indexTitreOffres" : "emploi.indexTitre", description: "emploi.indexDescription", chemin: "/emploi", vars: { o } });
}

export default async function IndexEmploi() {
  const { pages, total } = await catalogueEmploi();
  const [t, langue] = await Promise.all([tServeur(), langueDeLaPage()]);
  const offres = await compteurOffres();
  const chiffre = (p: Page) => (offres.total > 0 ? offres.de(p) : nombre(p));
  const secteurs = pages.filter(p => p.type === "secteur").sort((a, b) => chiffre(b) - chiffre(a));
  const cantons = pages.filter(p => p.type === "canton").sort((a, b) => chiffre(b) - chiffre(a));

  const metiers = pages.filter((p): p is Extract<Page, { type: "metier" }> => p.type === "metier" && !p.canton).sort((a, b) => b.o - a.o);
  const postes = pages.filter((p): p is Extract<Page, { type: "poste" }> => p.type === "poste" && !p.canton).sort((a, b) => b.o - a.o);
  // Les plus grandes villes ; les autres se trouvent sur la page de leur canton.
  const villes = pages.filter((p): p is Extract<Page, { type: "ville" }> => p.type === "ville").sort((a, b) => b.o - a.o).slice(0, 30);

  const Groupe = ({ titre, items }: { titre: string; items: { href: string; label: string; n: number }[] }) => (
    <section style={{ marginBottom: 32 }}>
      <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 12 }}>{titre}</h2>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {items.map(i => (
          <Link key={i.href} href={i.href} className="lien-emploi">
            {i.label} <span style={{ color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>{i.n}</span>
          </Link>
        ))}
      </div>
    </section>
  );

  return (
    <div className="page-root">
      <main className="page-main-md">
        <h1 style={{ fontSize: "clamp(22px, 3.2vw, 30px)", fontWeight: 800, letterSpacing: "-0.025em", marginBottom: 10 }}>{t("emploi.indexH1")}</h1>
        <p style={{ fontSize: 15, color: "var(--text-muted)", lineHeight: 1.6, maxWidth: 640, marginBottom: 28 }}>
          {offres.total > 0 ? t("emploi.indexIntroOffres", { o: offres.total, n: total }) : t("emploi.indexIntro", { n: total })}
        </p>
        {postes.length > 0 && <Groupe titre={t("emploi.parPoste")} items={postes.map(p => ({ href: cheminLangue(`/emploi/${p.slug}`, langue), label: p.poste[langue === "de" ? "de" : "fr"], n: p.o }))} />}
        {metiers.length > 0 && <Groupe titre={t("emploi.parMetier")} items={metiers.map(p => ({ href: cheminLangue(`/emploi/${p.slug}`, langue), label: t(`metiers.${p.metier}` as CleMessage), n: p.o }))} />}
        <Groupe titre={t("emploi.parSecteur")} items={secteurs.map(p => ({ href: cheminLangue(`/emploi/${p.slug}`, langue), label: p.type === "secteur" ? nomSecteur(p.secteur, langue) : "", n: chiffre(p) }))} />
        <Groupe titre={t("emploi.parCanton")} items={cantons.map(p => ({ href: cheminLangue(`/emploi/${p.slug}`, langue), label: p.type === "canton" ? nomCanton(p.canton, langue, CANTONS[p.canton].nom) : "", n: chiffre(p) }))} />
        {villes.length > 0 && <Groupe titre={t("emploi.parVille")} items={villes.map(p => ({ href: cheminLangue(`/emploi/${p.slug}`, langue), label: nomVille(p.ville, langue), n: p.o }))} />}
      </main>
    </div>
  );
}
