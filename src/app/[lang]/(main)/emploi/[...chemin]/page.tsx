import type { Metadata } from "next";
import type { Traduire } from "@/i18n/traduire";
import type { Langue } from "@/i18n/config";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LigneSuggestion } from "@/components/company/LigneSuggestion";
import { catalogueEmploi, pageEmploi, compteurOffres, lienOffres, CANTONS, nombre, slugifier, type Page, type FicheEmploi } from "@/lib/pagesEmploi";
import { urlFiche } from "@/lib/urlFiche";
import { urlOffre } from "@/lib/urlOffre";
import { createAdminClient } from "@/lib/supabase/admin";

type OffreRecente = { id: string; title: string; location: string | null; companies: { name: string; city: string | null } };

/**
 * Les offres les plus récentes des employeurs de la page. Chacune mène à sa
 * propre page : c'est ce qui fait de « emploi horlogerie Genève » une page
 * d'offres, et pas seulement une liste d'entreprises.
 */
async function offresRecentes(p: Page): Promise<OffreRecente[]> {
  let q = createAdminClient().from("offres_explorer" as "job_offers")
    .select("id, title, location, companies!inner(name, city, sector)")
    .in("companies.sector", p.type === "canton" ? await getSecteursEnLigne() : [p.secteur]);
  if (!offresSynchro) q = q.is("source", null);
  if (p.type !== "secteur") q = q.eq("canton", p.canton);
  // Une offre par employeur d'abord : douze annonces du même n'aident personne.
  const { data } = await q.order("rang_entreprise" as "created_at").order("created_at", { ascending: false }).limit(12);
  return (data ?? []) as unknown as OffreRecente[];
}
import { getSecteursEnLigne } from "@/lib/secteursEnLigne";
import { offresSynchro } from "@/lib/ouverture";
import { cheminLangue } from "@/i18n/chemin";
import { tServeur, langueDeLaPage } from "@/i18n/page";
import { alternates, adresse } from "@/i18n/meta";
import { nomSecteur } from "@/i18n/secteurs";
import { nomCanton, dansCanton } from "@/i18n/cantons";
import { localiserEntreprises } from "@/lib/traductionsEntreprises";

export const revalidate = 300;

export async function generateStaticParams() {
  try {
    const { pages } = await catalogueEmploi();
    // Les pages « secteur + canton », plus de deux cents, se fabriquent à la
    // première visite : les préparer toutes chargeait la base à chaque mise en ligne.
    return pages.filter(p => p.type !== "croise").map(p => ({ chemin: p.slug.split("/") }));
  } catch {
    return [];
  }
}

/** Le secteur et le lieu d'une page, dans la langue de la page. */
function mots(p: Page, langue: Langue) {
  const secteur = p.type === "canton" ? "" : nomSecteur(p.secteur, langue);
  const dans = p.type === "secteur" ? "" : dansCanton(p.canton, langue, CANTONS[p.canton].dans, CANTONS[p.canton].nom);
  return { secteur, dans };
}

/** En dessous, un chiffre dans le titre desservirait la page plus qu'il ne l'aide. */
const ASSEZ = 5;

function titre(p: Page, t: Traduire, langue: Langue, o: number): string {
  const v = mots(p, langue);
  if (o >= ASSEZ) {
    const lieu = p.type === "secteur" ? "" : nomCanton(p.canton, langue, CANTONS[p.canton].nom);
    return t(p.type === "secteur" ? "emploi.metaOffresSecteur" : p.type === "canton" ? "emploi.metaOffresCanton" : "emploi.metaOffresCroise", { ...v, lieu, o });
  }
  return t("emploi.metaTitre", { titre: t(p.type === "secteur" ? "emploi.titreSecteur" : p.type === "canton" ? "emploi.titreCanton" : "emploi.titreCroise", v), n: nombre(p) });
}

function h1(p: Page, t: Traduire, langue: Langue, o: number): string {
  const v = mots(p, langue);
  if (o >= ASSEZ) return t(p.type === "secteur" ? "emploi.h1OffresSecteur" : p.type === "canton" ? "emploi.h1OffresCanton" : "emploi.h1OffresCroise", v);
  return t(p.type === "secteur" ? "emploi.h1Secteur" : p.type === "canton" ? "emploi.h1Canton" : "emploi.h1Croise", v);
}

function intro(p: Page, t: Traduire, langue: Langue, o: number, n: number): string {
  const v = mots(p, langue);
  if (o >= ASSEZ) {
    return t(p.type === "secteur" ? "emploi.introOffresSecteur" : p.type === "canton" ? "emploi.introOffresCanton" : "emploi.introOffresCroise", { ...v, o, n });
  }
  const fin = t("emploi.introFin");
  if (p.type === "secteur") {
    const c = new Set(p.fiches.map(f => f.canton).filter(x => x && x !== "CH")).size;
    return `${t("emploi.introSecteur", { ...v, n: nombre(p), c })} ${fin}`;
  }
  const debut = t(p.type === "croise" ? "emploi.introCroise" : "emploi.introCanton", { ...v, n: p.locales.length });
  const nat = p.nationales.length > 0 ? ` ${t("emploi.introNationales", { n: p.nationales.length })}` : "";
  return `${debut}${nat} ${fin}`;
}

export async function generateMetadata({ params }: { params: Promise<{ chemin: string[] }> }): Promise<Metadata> {
  const [r, tr, langue] = await Promise.all([pageEmploi((await params).chemin.join("/")), tServeur(), langueDeLaPage()]);
  if (!r) return { title: tr("emploi.introuvable") };
  const p = r.page;
  const chemin = `/emploi/${p.slug}`;
  // « emploi » et « job » : les deux mots que les gens tapent réellement.
  const compteur = await compteurOffres();
  const o = compteur.de(p);
  const t = titre(p, tr, langue, o);
  const description = intro(p, tr, langue, o, compteur.employeurs(p)).slice(0, 158);
  return {
    title: t,
    description,
    alternates: alternates(chemin, langue),
    openGraph: { title: `${t} · Workie`, description, url: adresse(chemin, langue), siteName: "Workie", type: "website", locale: langue === "de" ? "de_CH" : "fr_CH" },
  };
}

function Liste({ titre, fiches }: { titre?: string; fiches: FicheEmploi[] }) {
  if (fiches.length === 0) return null;
  return (
    <section style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 18, overflow: "hidden", marginBottom: 20 }}>
      {titre && <h2 style={{ fontSize: 15, fontWeight: 700, padding: "18px 24px 14px" }}>{titre}</h2>}
      {fiches.map(f => <LigneSuggestion key={f.id} c={f} />)}
    </section>
  );
}

function Liens({ titre, liens }: { titre: string; liens: { href: string; label: string; n: number }[] }) {
  if (liens.length === 0) return null;
  return (
    <nav aria-label={titre} style={{ marginBottom: 24 }}>
      <h2 style={{ fontSize: 13, fontWeight: 700, color: "var(--text-muted)", marginBottom: 10 }}>{titre}</h2>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {liens.map(l => (
          <Link key={l.href} href={l.href} className="lien-emploi">
            {l.label} {l.n > 0 && <span style={{ color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>{l.n}</span>}
          </Link>
        ))}
      </div>
    </nav>
  );
}

export default async function PageEmploi({ params }: { params: Promise<{ chemin: string[] }> }) {
  const r = await pageEmploi((await params).chemin.join("/"));
  if (!r) notFound();
  const { page: p, pages } = r;
  const [t, langue] = await Promise.all([tServeur(), langueDeLaPage()]);
  const v = mots(p, langue);
  const compteur = await compteurOffres();
  const o = compteur.de(p);
  // Le chiffre à côté d'un lien : ses offres, ou ses employeurs à défaut.
  const chiffre = (x: Page) => (compteur.total > 0 ? compteur.de(x) : nombre(x));
  const nomC = (code: string) => nomCanton(code, langue, CANTONS[code].nom);

  // Maillage interne : depuis un secteur, ses cantons ; depuis un canton, ses
  // secteurs ; depuis une page croisée, les deux pages parentes.
  const croisees = pages.filter((x): x is Extract<Page, { type: "croise" }> => x.type === "croise");
  let liens: { titre: string; liens: { href: string; label: string; n: number }[] }[] = [];
  if (p.type === "secteur") {
    liens = [{ titre: t("emploi.parCanton"), liens: croisees.filter(x => x.secteur === p.secteur).map(x => ({ href: cheminLangue(`/emploi/${x.slug}`, langue), label: nomC(x.canton), n: chiffre(x) })) }];
  } else if (p.type === "canton") {
    liens = [{ titre: t("emploi.parSecteur"), liens: croisees.filter(x => x.canton === p.canton).map(x => ({ href: cheminLangue(`/emploi/${x.slug}`, langue), label: nomSecteur(x.secteur, langue), n: chiffre(x) })) }];
  } else {
    const sect = pages.find(x => x.type === "secteur" && x.secteur === p.secteur);
    const cant = pages.find(x => x.type === "canton" && x.canton === p.canton);
    liens = [{ titre: t("emploi.elargir"), liens: [
      ...(sect ? [{ href: cheminLangue(`/emploi/${sect.slug}`, langue), label: t("emploi.secteurSuisse", { secteur: v.secteur }), n: chiffre(sect) }] : []),
      ...(cant ? [{ href: cheminLangue(`/emploi/${cant.slug}`, langue), label: t("emploi.toutCanton", { canton: nomC(p.canton) }), n: chiffre(cant) }] : []),
    ] }];
  }

  const ariane = [
    { name: "Workie", item: adresse("/", langue) },
    { name: t("emploi.emploi"), item: adresse(`/emploi`, langue) },
    ...(p.type === "croise"
      ? [{ name: v.secteur, item: adresse(`/emploi/${slugifier(p.secteur)}`, langue) }, { name: nomC(p.canton), item: adresse(`/emploi/${p.slug}`, langue) }]
      : [{ name: p.type === "secteur" ? v.secteur : nomC(p.canton), item: adresse(`/emploi/${p.slug}`, langue) }]),
  ];
  const brutes = p.type === "secteur" ? p.fiches : [...p.locales, ...p.nationales];
  const recentes = await offresRecentes(p).catch(() => []);
  // Sous-secteurs dans la langue de la page.
  const tous = await localiserEntreprises(brutes, langue);
  const parId = new Map(tous.map(f => [f.id, f]));
  const loc = (l: FicheEmploi[]) => l.map(f => parId.get(f.id) ?? f);
  const jsonLd = [
    { "@context": "https://schema.org", "@type": "BreadcrumbList",
      itemListElement: ariane.map((a, i) => ({ "@type": "ListItem", position: i + 1, name: a.name, item: a.item })) },
    { "@context": "https://schema.org", "@type": "ItemList", name: h1(p, t, langue, o), numberOfItems: tous.length,
      itemListElement: tous.slice(0, 50).map((f, i) => ({ "@type": "ListItem", position: i + 1, name: f.name, url: adresse(urlFiche(f), langue) })) },
  ];

  return (
    <div className="page-root">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/<\/script>/gi, "<\\/script>") }} />
      <main className="page-main-md">
        <nav aria-label={t("emploi.ariane")} style={{ fontSize: 12.5, color: "var(--text-muted)", marginBottom: 14, display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Link href={cheminLangue("/emploi", langue)} style={{ color: "inherit" }}>{t("emploi.emploi")}</Link>
          {p.type === "croise" && <><span aria-hidden="true">/</span><Link href={cheminLangue(`/emploi/${slugifier(p.secteur)}`, langue)} style={{ color: "inherit" }}>{v.secteur}</Link></>}
        </nav>
        <h1 style={{ fontSize: "clamp(22px, 3.2vw, 30px)", fontWeight: 800, letterSpacing: "-0.025em", lineHeight: 1.15, marginBottom: 10, textWrap: "balance" }}>{h1(p, t, langue, o)}</h1>
        <p style={{ fontSize: 15, color: "var(--text-muted)", lineHeight: 1.6, maxWidth: 640, marginBottom: 20 }}>{intro(p, t, langue, o, compteur.employeurs(p))}</p>
        {o > 0 && <Link href={lienOffres(p)} rel="nofollow" className="btn btn-encre" style={{ marginBottom: 28 }}>{t("emploi.voirOffres", { o })}</Link>}

        {recentes.length > 0 && (
          <section style={{ marginBottom: 28 }}>
            <h2 style={{ fontSize: 13, fontWeight: 700, color: "var(--text-muted)", marginBottom: 10 }}>{t("emploi.offresRecentes")}</h2>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 8 }}>
              {recentes.map(o => (
                <li key={o.id}>
                  <Link href={cheminLangue(urlOffre(o, o.companies.name), langue)} style={{ display: "block", padding: "12px 14px", borderRadius: 12, border: "1px solid var(--border)", background: "var(--surface)", textDecoration: "none", color: "var(--text)", minHeight: 48 }}>
                    <span style={{ display: "block", fontSize: 14, fontWeight: 700, lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.title}</span>
                    <span style={{ display: "block", fontSize: 12.5, color: "var(--text-muted)", marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{[o.companies.name, o.location || o.companies.city].filter(Boolean).join(" · ")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {liens.map(l => <Liens key={l.titre} {...l} />)}

        {p.type === "secteur"
          ? <Liste fiches={loc(p.fiches)} />
          : <>
              <Liste titre={t("emploi.basees", { dans: v.dans })} fiches={loc(p.locales)} />
              <Liste titre={t("emploi.nationales")} fiches={loc(p.nationales)} />
            </>}
      </main>
    </div>
  );
}
