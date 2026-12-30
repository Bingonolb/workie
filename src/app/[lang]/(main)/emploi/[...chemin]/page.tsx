import type { Metadata } from "next";
import type { Traduire, CleMessage } from "@/i18n/traduire";
import type { Langue } from "@/i18n/config";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LigneSuggestion } from "@/components/company/LigneSuggestion";
import { catalogueEmploi, pageEmploi, compteurOffres, lienOffres, CANTONS, nombre, variantesVille, type Page, type FicheEmploi } from "@/lib/pagesEmploi";
import { motifSql, motRecherche, PAR_SLUG } from "@/lib/postes";
import { ColonnesLiens } from "@/components/offres/ColonnesLiens";
import { ChevronDown } from "lucide-react";
import { RechercheEmploi } from "@/components/offres/RechercheEmploi";
import { urlFiche } from "@/lib/urlFiche";
import { urlOffre } from "@/lib/urlOffre";
import { createAdminClient } from "@/lib/supabase/admin";

type OffreRecente = { id: string; title: string; location: string | null; companies: { name: string; city: string | null } };

/**
 * Les offres les plus récentes des employeurs de la page. Chacune mène à sa
 * propre page : c'est ce qui fait de « emploi horlogerie Genève » une page
 * d'offres, et pas seulement une liste d'entreprises.
 */
async function offresRecentes(p: Page, langue: Langue): Promise<OffreRecente[]> {
  let q = createAdminClient().from("offres_explorer" as "job_offers")
    .select("id, title, location, companies!inner(name, city, sector)")
    .in("companies.sector", p.type === "secteur" || p.type === "croise" ? [p.secteur] : await getSecteursEnLigne());
  if (!offresSynchro) q = q.is("source", null);
  if (p.type !== "secteur" && p.canton) q = q.eq("canton", p.canton);
  if (p.type === "ville") q = q.in("location", variantesVille(p.ville));
  if (p.type === "poste" && p.poste.contrat) q = q.eq("contract_type", p.poste.contrat);
  else if (p.type === "poste") {
    q = q.filter("titre_norm", "match", motifSql(p.poste.re));
    if (p.poste.sauf) q = q.not("titre_norm", "match", motifSql(p.poste.sauf));
  }
  if (p.type === "metier") q = q.eq("metier" as "langues", p.metier as never);
  // Une offre par employeur d'abord : douze annonces du même n'aident personne.
  // Et les offres dans la langue de la page en premier, comme dans Explorer.
  const { data } = await q.order((langue === "de" ? "rang_langue_de" : "rang_langue_fr") as "created_at").order("rang_entreprise" as "created_at").order("created_at", { ascending: false }).limit(p.type === "poste" || p.type === "metier" ? 36 : 24);
  return (data ?? []) as unknown as OffreRecente[];
}
import { getSecteursEnLigne } from "@/lib/secteursEnLigne";
import { offresSynchro } from "@/lib/ouverture";
import { cheminLangue } from "@/i18n/chemin";
import { tServeur, langueDeLaPage } from "@/i18n/page";
import { alternates, adresse } from "@/i18n/meta";
import { nomSecteur } from "@/i18n/secteurs";
import { nomCanton, dansCanton } from "@/i18n/cantons";
import { nomVille, aVille } from "@/i18n/lieux";
import { localiserEntreprises } from "@/lib/traductionsEntreprises";

export const revalidate = 300;

export async function generateStaticParams() {
  try {
    const { pages } = await catalogueEmploi();
    // Les pages « secteur + canton », plus de deux cents, se fabriquent à la
    // première visite : les préparer toutes chargeait la base à chaque mise en ligne.
    return pages.filter(p => p.type === "secteur" || p.type === "canton").map(p => ({ chemin: p.slug.split("/") }));
  } catch {
    return [];
  }
}

/** Le secteur et le lieu d'une page, dans la langue de la page. */
function mots(p: Page, t: Traduire, langue: Langue) {
  const secteur = p.type === "metier" ? t(`metiers.${p.metier}` as CleMessage) : p.type === "poste" ? p.poste[langue === "de" ? "de" : "fr"] : p.type === "canton" || p.type === "ville" ? "" : nomSecteur(p.secteur, langue);
  const canton = p.type === "secteur" ? null : p.canton;
  const dans = p.type === "ville" ? aVille(p.ville, langue) : canton ? dansCanton(canton, langue, CANTONS[canton].dans, CANTONS[canton].nom) : "";
  const lieu = p.type === "ville" ? nomVille(p.ville, langue) : canton ? nomCanton(canton, langue, CANTONS[canton].nom) : "";
  return { secteur, dans, lieu };
}

/** Une ville se dit comme un canton, un métier comme un secteur (avec ou sans lieu). */
function forme(p: Page): "Secteur" | "Canton" | "Croise" {
  if (p.type === "metier" || p.type === "poste") return p.canton ? "Croise" : "Secteur";
  return p.type === "secteur" ? "Secteur" : p.type === "croise" ? "Croise" : "Canton";
}

/** Coupe au dernier mot entier : Google affichait « annonce officie ». */
function couper(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, s.lastIndexOf(" ", max - 1)).replace(/[\s,;:.]+$/, "")}…`;
}

/** En dessous, un chiffre dans le titre desservirait la page plus qu'il ne l'aide. */
const ASSEZ = 5;

function titre(p: Page, t: Traduire, langue: Langue, o: number): string {
  const v = mots(p, t, langue);
  if (p.type === "poste" && p.poste.nu) return t(p.canton ? "emploi.metaNuLieu" : "emploi.metaNu", { ...v, o });
  if (o >= ASSEZ) return t(`emploi.metaOffres${forme(p)}`, { ...v, o });
  return t("emploi.metaTitre", { titre: t(`emploi.titre${forme(p)}`, v), n: nombre(p) });
}

function h1(p: Page, t: Traduire, langue: Langue, o: number): string {
  if (p.type === "poste" && p.poste.nu) return `${p.poste[langue === "de" ? "de" : "fr"]} ${mots(p, t, langue).dans || t("emploi.enSuisse")}`;
  return t(o >= ASSEZ ? `emploi.h1Offres${forme(p)}` : `emploi.h1${forme(p)}`, mots(p, t, langue));
}

function intro(p: Page, t: Traduire, langue: Langue, o: number, n: number): string {
  const v = mots(p, t, langue);
  if (p.type === "metier" || p.type === "poste") return t("emploi.introOffresMetier", { metier: v.secteur, ou: v.dans || t("emploi.enSuisse"), o, n });
  if (o >= ASSEZ || p.type === "ville") return t(`emploi.introOffres${forme(p)}`, { ...v, o, n });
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
  const description = couper(intro(p, tr, langue, o, compteur.employeurs(p)), 158);
  return {
    title: t,
    description,
    alternates: alternates(chemin, langue),
    openGraph: { title: `${t} · Workie`, description, url: adresse(chemin, langue), siteName: "Workie", type: "website", locale: langue === "de" ? "de_CH" : "fr_CH" },
  };
}

/**
 * Les employeurs de la page. Repliés dès que la liste est longue et que des
 * offres sont déjà affichées : dépliée, elle faisait vingt écrans de téléphone.
 */
function Liste({ titre, fiches, replier }: { titre: string; fiches: FicheEmploi[]; replier: boolean }) {
  if (fiches.length === 0) return null;
  if (replier && fiches.length > 6) return (
    <details className="emploi-employeurs">
      <summary><h2 style={{ fontSize: 15.5, fontWeight: 700 }}>{titre} <span style={{ color: "var(--text-muted)", fontWeight: 500 }}>{fiches.length}</span></h2><ChevronDown size={18} aria-hidden="true" /></summary>
      {fiches.map(f => <LigneSuggestion key={f.id} c={f} />)}
    </details>
  );
  return (
    <section style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 18, overflow: "hidden", marginBottom: 20 }}>
      <h2 style={{ fontSize: 15, fontWeight: 700, padding: "18px 24px 14px" }}>{titre}</h2>
      {fiches.map(f => <LigneSuggestion key={f.id} c={f} />)}
    </section>
  );
}

function Liens({ titre, liens }: { titre: string; liens: { href: string; label: string; n: number }[] }) {
  if (liens.length === 0) return null;
  return (
    <nav aria-label={titre} style={{ marginBottom: 36 }}>
      <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>{titre}</h2>
      <ColonnesLiens liens={liens} />
    </nav>
  );
}

export default async function PageEmploi({ params }: { params: Promise<{ chemin: string[] }> }) {
  const r = await pageEmploi((await params).chemin.join("/"));
  if (!r) {
    // Un métier qui n'a plus assez d'offres dans ce canton : la page suisse répond.
    const [poste, canton] = (await params).chemin;
    if (canton && PAR_SLUG.has(poste) && Object.values(CANTONS).some(c => c.slug === canton)) redirect(cheminLangue(`/emploi/${poste}`, await langueDeLaPage()));
    notFound();
  }
  const { page: p, pages } = r;
  const [t, langue] = await Promise.all([tServeur(), langueDeLaPage()]);
  const v = mots(p, t, langue);
  const compteur = await compteurOffres();
  const o = compteur.de(p);
  // Le chiffre à côté d'un lien : ses offres, ou ses employeurs à défaut.
  const chiffre = (x: Page) => (compteur.total > 0 ? compteur.de(x) : nombre(x));
  const nomC = (code: string) => nomCanton(code, langue, CANTONS[code].nom);

  // Maillage interne : depuis un secteur, ses cantons ; depuis un canton, ses
  // secteurs ; depuis une page croisée, les deux pages parentes.
  const croisees = pages.filter((x): x is Extract<Page, { type: "croise" }> => x.type === "croise");
  const lien = (x: Page, label: string) => ({ href: cheminLangue(`/emploi/${x.slug}`, langue), label, n: chiffre(x) });
  const tri = <T extends Page>(l: T[]) => l.sort((a, b) => chiffre(b) - chiffre(a));
  const villes = (canton: string) => tri(pages.filter((x): x is Extract<Page, { type: "ville" }> => x.type === "ville" && x.canton === canton && x.slug !== p.slug)).map(x => lien(x, nomVille(x.ville, langue)));
  const metiers = (canton: string | null) => tri(pages.filter((x): x is Extract<Page, { type: "metier" }> => x.type === "metier" && x.canton === canton)).map(x => lien(x, t(`metiers.${x.metier}` as CleMessage)));
  const postes = (canton: string | null, max: number) => tri(pages.filter((x): x is Extract<Page, { type: "poste" }> => x.type === "poste" && x.canton === canton && x.slug !== p.slug)).slice(0, max).map(x => lien(x, x.poste[langue === "de" ? "de" : "fr"]));
  const cantonPage = (canton: string) => pages.find(x => x.type === "canton" && x.canton === canton);
  let liens: { titre: string; liens: { href: string; label: string; n: number }[] }[] = [];
  let parent: { href: string; nom: string } | null = null;
  if (p.type === "secteur") {
    liens = [{ titre: t("emploi.parCanton"), liens: croisees.filter(x => x.secteur === p.secteur).map(x => lien(x, nomC(x.canton))) }];
  } else if (p.type === "canton") {
    liens = [
      { titre: t("emploi.parVille"), liens: villes(p.canton) },
      { titre: t("emploi.parPoste"), liens: postes(p.canton, 40) },
      { titre: t("emploi.parMetier"), liens: metiers(p.canton) },
      { titre: t("emploi.parSecteur"), liens: croisees.filter(x => x.canton === p.canton).map(x => lien(x, nomSecteur(x.secteur, langue))) },
    ];
  } else if (p.type === "ville") {
    const cant = cantonPage(p.canton);
    if (cant) parent = { href: `/emploi/${cant.slug}`, nom: nomC(p.canton) };
    liens = [
      { titre: t("emploi.elargir"), liens: cant ? [lien(cant, t("emploi.toutCanton", { canton: nomC(p.canton) }))] : [] },
      { titre: t("emploi.villesProches"), liens: villes(p.canton) },
    ];
  } else if (p.type === "poste" && !p.canton) {
    liens = [
      { titre: t("emploi.parCanton"), liens: tri(pages.filter((x): x is Extract<Page, { type: "poste" }> => x.type === "poste" && x.poste.slug === p.poste.slug && !!x.canton)).map(x => lien(x, nomC(x.canton!))) },
      { titre: t("emploi.autresMetiers"), liens: postes(null, 24) },
    ];
  } else if (p.type === "metier" && !p.canton) {
    liens = [
      { titre: t("emploi.parCanton"), liens: tri(pages.filter((x): x is Extract<Page, { type: "metier" }> => x.type === "metier" && x.metier === p.metier && !!x.canton)).map(x => lien(x, nomC(x.canton!))) },
      { titre: t("emploi.autresMetiers"), liens: metiers(null).filter(x => x.label !== v.secteur) },
    ];
  } else {
    const large = p.type === "poste" ? pages.find(x => x.type === "poste" && x.poste.slug === p.poste.slug && !x.canton) : p.type === "metier"
      ? pages.find(x => x.type === "metier" && x.metier === p.metier && !x.canton)
      : pages.find(x => x.type === "secteur" && x.secteur === p.secteur);
    const cant = cantonPage(p.canton!);
    if (large) parent = { href: `/emploi/${large.slug}`, nom: v.secteur };
    liens = [{ titre: t("emploi.elargir"), liens: [
      ...(large ? [lien(large, t("emploi.secteurSuisse", { secteur: v.secteur }))] : []),
      ...(cant ? [lien(cant, t("emploi.toutCanton", { canton: nomC(p.canton!) }))] : []),
    ] }, ...(p.type === "poste" ? [{ titre: t("emploi.autresMetiers"), liens: postes(p.canton, 16) }] : [])];
  }

  const ariane = [
    { name: "Workie", item: adresse("/", langue) },
    { name: t("emploi.emploi"), item: adresse(`/emploi`, langue) },
    ...(parent ? [{ name: parent.nom, item: adresse(parent.href, langue) }] : []),
    { name: v.lieu || v.secteur, item: adresse(`/emploi/${p.slug}`, langue) },
  ];
  const brutes = p.type === "secteur" ? p.fiches : p.type === "metier" || p.type === "poste" ? [] : p.type === "ville" ? p.locales : [...p.locales, ...p.nationales];
  const recentes = await offresRecentes(p, langue).catch(() => []);
  // Sous-secteurs dans la langue de la page.
  const tous = await localiserEntreprises(brutes, langue);
  const parId = new Map(tous.map(f => [f.id, f]));
  const loc = (l: FicheEmploi[]) => l.map(f => parId.get(f.id) ?? f);
  const jsonLd = [
    { "@context": "https://schema.org", "@type": "BreadcrumbList",
      itemListElement: ariane.map((a, i) => ({ "@type": "ListItem", position: i + 1, name: a.name, item: a.item })) },
    // Sans employeur à nommer (page de métier), on énumère les offres affichées.
    ...(tous.length === 0 ? (recentes.length ? [{ "@context": "https://schema.org", "@type": "ItemList", name: h1(p, t, langue, o), numberOfItems: recentes.length,
      itemListElement: recentes.map((x, i) => ({ "@type": "ListItem", position: i + 1, name: x.title, url: adresse(urlOffre(x, x.companies.name), langue) })) }] : []) : [{ "@context": "https://schema.org", "@type": "ItemList", name: h1(p, t, langue, o), numberOfItems: tous.length,
      itemListElement: tous.slice(0, 50).map((f, i) => ({ "@type": "ListItem", position: i + 1, name: f.name, url: adresse(urlFiche(f), langue) })) }]),
  ];

  return (
    <div className="page-root">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/<\/script>/gi, "<\\/script>") }} />
      <style>{`
        .emploi-employeurs { background: var(--surface); border: 1px solid var(--border); border-radius: 18px; overflow: hidden; margin-bottom: 14px; }
        .emploi-employeurs summary { list-style: none; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 60px; padding: 0 24px; }
        .emploi-employeurs summary::-webkit-details-marker { display: none; }
        .emploi-employeurs summary svg { flex: none; color: var(--text-muted); transition: transform .2s; }
        .emploi-employeurs[open] summary svg { transform: rotate(180deg); }
        @media (max-width: 640px) { .emploi-employeurs summary { padding: 0 16px; } }
      `}</style>
      <main className="page-main-md">
        <nav aria-label={t("emploi.ariane")} style={{ fontSize: 12.5, color: "var(--text-muted)", marginBottom: 14, display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Link href={cheminLangue("/emploi", langue)} style={{ color: "inherit" }}>{t("emploi.emploi")}</Link>
          {parent && <><span aria-hidden="true">/</span><Link href={cheminLangue(parent.href, langue)} style={{ color: "inherit" }}>{parent.nom}</Link></>}
        </nav>
        <h1 style={{ fontSize: "clamp(22px, 3.2vw, 30px)", fontWeight: 800, letterSpacing: "-0.025em", lineHeight: 1.15, marginBottom: 10, textWrap: "balance" }}>{h1(p, t, langue, o)}</h1>
        <p style={{ fontSize: 15, color: "var(--text-muted)", lineHeight: 1.6, maxWidth: 640, marginBottom: 20 }}>{intro(p, t, langue, o, compteur.employeurs(p))}</p>
        <RechercheEmploi canton={p.type === "secteur" ? "" : p.canton ?? ""} q={p.type === "ville" ? p.ville : p.type === "poste" ? motRecherche(p.poste, langue === "de" ? "de" : "fr") : ""} />

        {recentes.length > 0 && (
          <section style={{ marginBottom: 28 }}>
            <h2 style={{ fontSize: 13, fontWeight: 700, color: "var(--text-muted)", marginBottom: 10 }}>{t("emploi.offresRecentes")}</h2>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 8 }}>
              {recentes.map(o => (
                <li key={o.id}>
                  <Link href={cheminLangue(urlOffre(o, o.companies.name), langue)} style={{ display: "block", padding: "12px 14px", borderRadius: 12, border: "1px solid var(--border)", background: "var(--surface)", textDecoration: "none", color: "var(--text)", minHeight: 48 }}>
                    <span style={{ display: "block", fontSize: 14, fontWeight: 700, lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.title}</span>
                    <span style={{ display: "block", fontSize: 12.5, color: "var(--text-muted)", marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{[o.companies.name, nomVille(o.location || o.companies.city || "", langue)].filter(Boolean).join(" · ")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {o > 0 && <Link href={lienOffres(p)} rel="nofollow" className="btn btn-encre" style={{ marginBottom: 32 }}>{p.type === "poste" ? t("emploi.voirCesOffres") : t("emploi.voirOffres", { o })}</Link>}

        {p.type === "poste" && <Liens titre={t("emploi.quiRecrute")} liens={p.recruteurs.map(x => ({ href: cheminLangue(urlFiche(x.fiche), langue), label: x.fiche.name, n: x.n }))} />}

        {liens.map(l => <Liens key={l.titre} {...l} />)}

        {p.type === "secteur"
          ? <Liste titre={t("emploi.employeurs")} fiches={loc(p.fiches)} replier={recentes.length > 0} />
          : p.type === "metier" || p.type === "poste" ? null
          : p.type === "ville" ? <Liste titre={t("emploi.basees", { dans: v.dans })} fiches={loc(p.locales)} replier={recentes.length > 0} />
          : <>
              <Liste titre={t("emploi.basees", { dans: v.dans })} fiches={loc(p.locales)} replier={recentes.length > 0} />
              <Liste titre={t("emploi.nationales")} fiches={loc(p.nationales)} replier={recentes.length > 0} />
            </>}
      </main>
    </div>
  );
}
