import { lu } from "@/lib/lu";
import { cantonPoste } from "@/lib/offres";
import type { Metadata } from "next";
import { VERSION_CARTE } from "@/lib/versionCarte";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { ExternalLink, MapPin, ChevronRight } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSecteursEnLigne } from "@/lib/secteursEnLigne";
import { COLONNES_OFFRE, versOffreAffichee } from "@/lib/offresAffichage";
import { urlFiche } from "@/lib/urlFiche";
import { urlOffre, idDOffre } from "@/lib/urlOffre";
import { tServeur, langueDeLaPage } from "@/i18n/page";
import { adresse } from "@/i18n/meta";
import { cheminLangue } from "@/i18n/chemin";
import { nomCanton } from "@/i18n/cantons";
import { nomVille } from "@/i18n/lieux";
import { langueCanonique } from "@/lib/langueCanonique";
import { catalogueEmploi, variantesVille, CANTONS } from "@/lib/pagesEmploi";
import { postesDuTitre } from "@/lib/postes";
import { offresSynchro } from "@/lib/ouverture";
import { SITE_URL } from "@/lib/siteUrl";
import { BoutonPartagerOffre } from "@/components/offres/BoutonPartagerOffre";
import { libelleContrat, libelleValeurOffre } from "@/i18n/contrat";
import { entrepriseRecoit } from "@/lib/candidatures";

/**
 * Une offre, une page : ce que Google montre quand on cherche « comptable
 * Lausanne » ou « Omega horloger ». Jusqu'ici une offre n'existait que dans une
 * fenêtre d'aperçu, sans adresse : rien à indexer, rien à partager.
 *
 * Mêmes règles que partout ailleurs : seulement les secteurs en ligne, jamais
 * une fiche masquée, jamais une offre sans texte (une page vide est pire que
 * pas de page). Une offre close le dit, sans son texte et hors de Google, et
 * mène aux autres postes de l'employeur. Le bouton mène à l'annonce officielle : Workie ne
 * reçoit pas de candidatures, il y conduit.
 */
export const revalidate = 3600;

const lireOffre = cache(async (id: string) => {
  const { data } = await lu(() => createAdminClient().from("job_offers").select(COLONNES_OFFRE)
    .eq("id", id).eq("companies.masquee" as never, false as never).maybeSingle(), "offre");
  if (!data) return null;
  const o = versOffreAffichee(data);
  const texte = [o.description, o.missions, o.requirements, o.avantages].filter(Boolean).join(" ");
  if (!o.cloturee && texte.replace(/\s+/g, " ").trim().length < 40) return null;
  const enLigne = await getSecteursEnLigne();
  if (!o.entreprise.sector || !enLigne.includes(o.entreprise.sector)) return null;
  return o;
});

async function offreDe(cle: string) {
  const id = idDOffre(cle);
  return id ? lireOffre(id) : null;
}

/**
 * Les offres suivantes du même employeur, dans la même langue. « Suivantes »
 * par identifiant, en revenant au début : chaque offre est ainsi liée depuis
 * d'autres, et un moteur de recherche les atteint toutes, pas seulement les
 * quatre que montre la fiche.
 */
async function autresOffres(o: { id: string; langue?: string | null; entreprise: { id: string } }) {
  const lire = async (apres: boolean, n: number) => {
    let q = createAdminClient().from("job_offers").select("id, title, location")
      .eq("company_id", o.entreprise.id).eq("is_active", true).or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
      // Une offre sans texte n'a pas de page : ne jamais y mener.
      .like("description", "_".repeat(40) + "%");
    if (o.langue) q = q.eq("langue" as "langues", o.langue as never);
    if (!offresSynchro) q = q.is("source", null);
    const { data } = await (apres ? q.gt("id", o.id) : q.lt("id", o.id)).order("id").limit(n);
    return (data ?? []) as { id: string; title: string; location: string | null }[];
  };
  const suite = await lire(true, 6);
  return suite.length < 6 ? [...suite, ...await lire(false, 6 - suite.length)] : suite;
}

function taux(min: number | null, max: number | null): string | null {
  const a = Number(min) || null, b = Number(max) || null;
  if (!a && !b) return null;
  return a && b && a !== b ? `${a}-${b} %` : `${b ?? a} %`;
}

/** Le texte en paragraphes, lignes conservées : le même découpage que l'aperçu. */
function Texte({ texte }: { texte: string | null }) {
  const blocs = (texte ?? "").replace(/\r/g, "").split(/\n\s*\n/).map(b => b.split("\n").map(l => l.trim()).filter(Boolean)).filter(b => b.length);
  return <>{blocs.map((b, i) => {
    const puces = b.every(l => /^[-•*·]\s/.test(l));
    return puces
      ? <ul key={i} style={{ margin: "0 0 14px", paddingLeft: 20 }}>{b.map((l, j) => <li key={j} style={{ marginBottom: 4 }}>{l.replace(/^[-•*·]\s+/, "")}</li>)}</ul>
      : <p key={i} style={{ margin: "0 0 14px" }}>{b.map((l, j) => <span key={j}>{j > 0 && <br />}{l}</span>)}</p>;
  })}</>;
}

/** Le texte brut pour les données structurées, en HTML minimal comme le demande Google. */
function texteHtml(s: string): string {
  const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return s.replace(/\r/g, "").split(/\n\s*\n/).map(b => `<p>${esc(b.trim()).replace(/\n/g, "<br>")}</p>`).join("");
}

function typeEmploi(contrat: string | null, max: number | null): string[] {
  const t: string[] = [];
  if (contrat === "Stage" || contrat === "Apprentissage") t.push("INTERN");
  else if (contrat === "CDD" || contrat === "Temporaire") t.push("TEMPORARY");
  const m = Number(max) || 0;
  if (m && m < 100) t.push("PART_TIME"); else if (m === 100) t.push("FULL_TIME");
  return t;
}

export async function generateMetadata({ params }: { params: Promise<{ cle: string }> }): Promise<Metadata> {
  const [o, t, langue] = await Promise.all([offreDe((await params).cle), tServeur(), langueDeLaPage()]);
  if (!o) return { title: t("emploi.introuvable"), robots: { index: false } };
  const nom = o.entreprise.name;
  if (o.cloturee) return { title: t("pageOffre.metaTitre", { titre: o.title, nom }), robots: { index: false, follow: true } };
  const lieu = nomVille(o.location || o.entreprise.city || "", langue) || t("pageOffre.suisse");
  // Le lieu dans le titre, sauf s'il y est déjà : « vendeur Lausanne » est ce qu'on tape.
  const titre = o.location && !o.title.toLowerCase().includes(o.location.toLowerCase())
    ? t("pageOffre.metaTitreLieu", { titre: o.title, nom, lieu: nomVille(o.location, langue) })
    : t("pageOffre.metaTitre", { titre: o.title, nom });
  const description = t("pageOffre.metaDescription", { titre: o.title, nom, lieu });
  // Une offre n'est jamais traduite : une seule adresse compte pour les moteurs.
  const url = adresse(urlOffre(o, nom), langueCanonique(o.langue));
  // Carte d'aperçu pour le partage : intitulé, employeur, lieu, contrat.
  const image = { url: `${SITE_URL}/api/og/offre/${o.id}?l=${langue}&v=${VERSION_CARTE}`, width: 1200, height: 630, alt: titre, type: "image/jpeg" };
  return {
    title: titre,
    description,
    alternates: { canonical: url },
    openGraph: { title: titre, description, url, siteName: "Workie", type: "website", locale: langue === "de" ? "de_CH" : "fr_CH", images: [image] },
    twitter: { card: "summary_large_image", title: titre, description, images: [image.url] },
  };
}

export default async function PageOffre({ params }: { params: Promise<{ cle: string }> }) {
  const cle = (await params).cle;
  const o = await offreDe(cle);
  if (!o) notFound();
  const [t, langue] = await Promise.all([tServeur(), langueDeLaPage()]);
  const nom = o.entreprise.name;
  const chemin = urlOffre(o, nom);
  // Un titre modifié depuis : l'ancienne adresse mène à la nouvelle.
  if (!chemin.endsWith(`/${cle}`)) permanentRedirect(langue === "fr" ? chemin : `/${langue}${chemin}`);
  const fiche = cheminLangue(urlFiche(o.entreprise), langue);
  const lieu = o.location || o.entreprise.city;
  const canton = cantonPoste(o.location, o.entreprise.canton);
  const pastilles = [taux(o.taux_min, o.taux_max), libelleContrat(t, o.contract_type), libelleValeurOffre(t, o.work_mode), libelleValeurOffre(t, o.experience_level)].filter(Boolean) as string[];
  const lien = o.apply_url && /^https?:\/\//.test(o.apply_url) ? o.apply_url : null;
  // Entreprise pilote Pro Max : on postule ici, sans quitter Workie.
  const surWorkie = await entrepriseRecoit(o.entreprise.id);
  const texteComplet = [o.description, o.missions && `${t("fiche.missions")}\n${o.missions}`, o.requirements && `${t("fiche.profil")}\n${o.requirements}`, o.avantages && `${t("fiche.offrons")}\n${o.avantages}`].filter(Boolean).join("\n\n");

  const [autres, { pages }] = await Promise.all([autresOffres(o).catch(() => []), catalogueEmploi().catch(() => ({ pages: [] }))]);
  // Où continuer : le même métier (dans le canton s'il y a assez d'offres), la ville, le canton.
  const memes = postesDuTitre(o.title).slice(0, 2).flatMap(x => {
    const p = pages.find(y => y.slug === `${x.slug}/${canton ? CANTONS[canton]?.slug : ""}`) ?? pages.find(y => y.slug === x.slug);
    return p?.type === "poste" ? [{ slug: p.slug, nu: x.nu, nom: `${x[langue === "de" ? "de" : "fr"]}${p.canton ? `, ${nomCanton(p.canton, langue, CANTONS[p.canton].nom)}` : ""}` }] : [];
  });
  const ailleurs: { slug: string; nom: string; nu?: boolean }[] = [...memes, ...pages.flatMap(p =>
    p.type === "ville" && o.location && p.canton === canton && variantesVille(p.ville).includes(o.location) ? [{ slug: p.slug, nom: nomVille(p.ville, langue) }]
    : p.type === "canton" && p.canton === canton ? [{ slug: p.slug, nom: nomCanton(p.canton, langue, CANTONS[p.canton].nom) }] : [])];

  // Où aller ensuite : la fiche, les autres offres de l'employeur, les pages voisines.
  const suite = (
    <>
      <Link href={fiche} style={{ display: "block", marginTop: 28, padding: 18, borderRadius: 16, border: "1px solid var(--border)", background: "var(--surface)", textDecoration: "none", color: "var(--text)" }}>
        <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontWeight: 700, fontSize: 15 }}>{t("pageOffre.decouvrir", { nom })}<ChevronRight size={18} aria-hidden="true" /></span>
        <span style={{ display: "block", marginTop: 4, fontSize: 13.5, color: "var(--text-muted)" }}>{t("pageOffre.decouvrirTexte")}</span>
      </Link>

      {autres.length > 0 && (
        <section style={{ marginTop: 28 }}>
          <h2 style={{ fontSize: 17, fontWeight: 700, margin: "0 0 6px" }}>{t("pageOffre.autres", { nom })}</h2>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {autres.map(a => (
              <li key={a.id} style={{ borderBottom: "1px solid var(--border)" }}>
                <Link href={cheminLangue(urlOffre(a, nom), langue)} prefetch={false} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 56, padding: "8px 0", textDecoration: "none", color: "var(--text)" }}>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 14.5, fontWeight: 600, lineHeight: 1.35 }}>{a.title}</span>
                    {a.location && <span style={{ display: "block", fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>{nomVille(a.location, langue)}</span>}
                  </span>
                  <ChevronRight size={16} aria-hidden="true" style={{ flexShrink: 0, color: "var(--text-muted)" }} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {ailleurs.length > 0 && (
        <nav aria-label={t("pageOffre.ailleurs")} style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 20 }}>
          {ailleurs.map(a => <Link key={a.slug} href={cheminLangue(`/emploi/${a.slug}`, langue)} className="lien-emploi">{a.nu ? a.nom : t("pied.emploiCanton", { canton: a.nom })}</Link>)}
        </nav>
      )}
    </>
  );

  if (o.cloturee) return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "24px 16px 120px" }}>
      <p style={{ fontSize: 14, fontWeight: 600, color: "var(--text-muted)", margin: "0 0 8px" }}>{t("pageOffre.closeTitre")}</p>
      <h1 style={{ fontSize: "clamp(22px, 5vw, 30px)", fontWeight: 800, lineHeight: 1.2, color: "var(--text)", margin: "0 0 10px", textWrap: "balance" }}>{o.title}</h1>
      <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--text-muted)", margin: 0 }}>{t("pageOffre.closeTexte", { nom })}</p>
      {suite}
    </main>
  );

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: o.title,
    description: texteHtml(texteComplet),
    datePosted: o.created_at ?? undefined,
    ...(typeEmploi(o.contract_type, o.taux_max).length ? { employmentType: typeEmploi(o.contract_type, o.taux_max) } : {}),
    hiringOrganization: { "@type": "Organization", name: nom, url: adresse(urlFiche(o.entreprise), langue) },
    jobLocation: { "@type": "Place", address: { "@type": "PostalAddress", ...(lieu ? { addressLocality: lieu } : {}), ...(canton ? { addressRegion: canton } : {}), addressCountry: "CH" } },
    directApply: surWorkie,
    url: adresse(chemin, langueCanonique(o.langue)),
  };

  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "24px 16px 120px" }}>
      {/* Google Jobs : seulement les offres que l'employeur publie lui-même sur
          Workie. Google exige le texte complet et l'accord de l'entreprise ; une
          offre reprise de son site n'est ici qu'un résumé. Sans lieu connu, rien
          non plus, plutôt que la ville du siège. */}
      {!o.source && o.location && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />}
      <Link href={fiche} style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", textDecoration: "none", marginBottom: 6 }}>
        {nom}<ChevronRight size={13} aria-hidden="true" />
      </Link>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 14 }}>
        <h1 style={{ flex: 1, fontSize: "clamp(22px, 5vw, 30px)", fontWeight: 800, lineHeight: 1.2, color: "var(--text)", margin: 0, textWrap: "balance" }}>{o.title}</h1>
        <BoutonPartagerOffre id={o.id} titre={o.title} entreprise={nom} style={{ width: 44, height: 44 }} />
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 24 }}>
        {lieu && <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 13, fontWeight: 600, padding: "5px 10px", borderRadius: 50, border: "1px solid var(--border)", color: "var(--text)" }}><MapPin size={13} aria-hidden="true" />{lieu}</span>}
        {pastilles.map(p => <span key={p} style={{ fontSize: 13, fontWeight: 600, padding: "5px 10px", borderRadius: 50, background: "var(--surface3)", color: "var(--text)" }}>{p}</span>)}
      </div>

      <article style={{ fontSize: 15.5, lineHeight: 1.7, color: "var(--text)" }}>
        <Texte texte={o.description} />
        {([["fiche.missions", o.missions], ["fiche.profil", o.requirements], ["fiche.offrons", o.avantages]] as const).map(([cleTitre, txt]) => txt ? (
          <section key={cleTitre}>
            <h2 style={{ fontSize: 17, fontWeight: 700, margin: "22px 0 10px" }}>{t(cleTitre)}</h2>
            <Texte texte={txt} />
          </section>
        ) : null)}
      </article>

      {o.created_at && (
        <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "18px 0 0" }}>
          {t("fiche.publiee", { date: new Date(o.created_at).toLocaleDateString(langue === "de" ? "de-CH" : "fr-CH", { day: "numeric", month: "long", year: "numeric" }) })}
          {o.source ? ` · ${t("pageOffre.source", { nom })}` : ""}
        </p>
      )}

      {surWorkie && (
        <div style={{ marginTop: 24 }}>
          <Link href={`/postuler/${o.id}`} className="btn btn-marque btn-lg btn-bloc" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
            {t("postuler.bouton")}
          </Link>
          <p style={{ fontSize: 13, color: "var(--text-muted)", textAlign: "center", margin: "8px 0 0" }}>{t("postuler.boutonTexte", { nom })}</p>
          {o.source && lien && (
            <a href={lien} target="_blank" rel="noopener nofollow" style={{ marginTop: 6, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44, fontSize: 14, fontWeight: 600, color: "var(--text-muted)", textDecoration: "none" }}>
              {t("pageOffre.lireCompleteCourt")} <ExternalLink size={15} aria-hidden="true" />
            </a>
          )}
        </div>
      )}

      {lien && !surWorkie && (
        <a href={lien} target="_blank" rel="noopener nofollow" className="btn btn-encre btn-lg btn-bloc" style={{ marginTop: 24, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
          {t("pageOffre.postuler", { nom })} <ExternalLink size={16} aria-hidden="true" />
        </a>
      )}

      {suite}
    </main>
  );
}
