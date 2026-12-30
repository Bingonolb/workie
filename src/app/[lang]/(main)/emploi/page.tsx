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
import { motRecherche } from "@/lib/postes";
import type { Langue } from "@/i18n/config";
import { ChevronDown } from "lucide-react";
import { ColonnesLiens } from "@/components/offres/ColonnesLiens";
import { RechercheEmploi } from "@/components/offres/RechercheEmploi";
import { CarteOffre, StylesCartesOffre } from "@/components/offres/CarteOffre";
import { COLONNES_OFFRE, versOffreAffichee, marquerPilotes } from "@/lib/offresAffichage";
import { localiserOffres } from "@/lib/traductionsEntreprises";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSecteursEnLigne } from "@/lib/secteursEnLigne";
import { offresSynchro } from "@/lib/ouverture";

export const revalidate = 300;

/** Les premières offres d'Explorer, dans le même ordre : une par employeur, langue du site d'abord. */
async function premieresOffres(langue: Langue) {
  let q = createAdminClient().from("offres_explorer" as "job_offers").select(COLONNES_OFFRE).in("companies.sector", await getSecteursEnLigne());
  if (!offresSynchro) q = q.is("source", null);
  const { data } = await q.order((langue === "de" ? "rang_langue_de" : "rang_langue_fr") as "created_at")
    .order("rang_entreprise" as "created_at").order("melange" as "created_at").order("id").limit(12);
  return marquerPilotes(await localiserOffres((data ?? []).map(versOffreAffichee), langue));
}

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

  const de = langue === "de";
  const lien = (p: Page) => cheminLangue(`/emploi/${p.slug}`, langue);
  const dernieres = await premieresOffres(langue).catch(() => []);

  // Les listes de liens servent à parcourir (et à Google) : repliées, après les
  // offres. Elles restent dans la page, donc lisibles par les moteurs.
  const rubriques = [
    { titre: t("emploi.parPoste"), items: postes.map(p => ({ href: lien(p), label: p.poste[de ? "de" : "fr"], n: p.o })) },
    { titre: t("emploi.parCanton"), items: cantons.map(p => ({ href: lien(p), label: p.type === "canton" ? nomCanton(p.canton, langue, CANTONS[p.canton].nom) : "", n: chiffre(p) })) },
    { titre: t("emploi.parVille"), items: villes.map(p => ({ href: lien(p), label: nomVille(p.ville, langue), n: p.o })) },
    { titre: t("emploi.parSecteur"), items: secteurs.map(p => ({ href: lien(p), label: p.type === "secteur" ? nomSecteur(p.secteur, langue) : "", n: chiffre(p) })) },
    { titre: t("emploi.parMetier"), items: metiers.map(p => ({ href: lien(p), label: t(`metiers.${p.metier}` as CleMessage), n: p.o })) },
  ].filter(r => r.items.length > 0);

  return (
    <div className="page-root">
      <StylesCartesOffre />
      <style>{`
        .emploi-rubriques { margin-top: 44px; border-top: 1px solid var(--border); }
        .emploi-rubriques details { border-bottom: 1px solid var(--border); }
        .emploi-rubriques summary { list-style: none; cursor: pointer; display: flex; align-items: center; justify-content: space-between; min-height: 56px; }
        .emploi-rubriques summary::-webkit-details-marker { display: none; }
        .emploi-rubriques summary h3 { font-size: 15.5px; font-weight: 650; }
        .emploi-rubriques summary svg { color: var(--text-muted); transition: transform .2s; }
        .emploi-rubriques details[open] summary svg { transform: rotate(180deg); }
        @media (max-width: 640px) { .emploi-dernieres > :nth-child(n+7) { display: none; } }
      `}</style>
      <main className="page-main-md">
        <h1 style={{ fontSize: "clamp(22px, 3.2vw, 30px)", fontWeight: 800, letterSpacing: "-0.025em", marginBottom: 10 }}>{t("emploi.indexH1")}</h1>
        <p style={{ fontSize: 15, color: "var(--text-muted)", lineHeight: 1.6, maxWidth: 640, marginBottom: 20 }}>
          {offres.total > 0 ? t("emploi.indexIntroOffres", { o: offres.total }) : t("emploi.indexIntro", { n: total })}
        </p>
        <RechercheEmploi metiers={[...new Set(postes.map(p => motRecherche(p.poste, de ? "de" : "fr")))]} />

        {dernieres.length > 0 && (
          <section>
            <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 14 }}>{t("emploi.aDecouvrir")}</h2>
            <div className="offres-grille emploi-dernieres">
              {dernieres.map(o => <CarteOffre key={o.id} o={o} />)}
            </div>
            <div style={{ textAlign: "center", marginTop: 28 }}>
              <Link href={cheminLangue("/explore?vue=offres", langue)} rel="nofollow" className="btn btn-encre">{t("emploi.voirOffres", { o: offres.total })}</Link>
            </div>
          </section>
        )}

        <nav className="emploi-rubriques" aria-label={t("emploi.parcourir")}>
          {rubriques.map(r => (
            <details key={r.titre}>
              <summary><h3>{r.titre}</h3><ChevronDown size={18} aria-hidden="true" /></summary>
              <div style={{ paddingBottom: 24 }}><ColonnesLiens liens={r.items} /></div>
            </details>
          ))}
        </nav>
      </main>
    </div>
  );
}
