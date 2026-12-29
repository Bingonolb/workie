import { meta } from "@/i18n/meta";
import { tServeur, langueDeLaPage } from "@/i18n/page";
import { nomCanton } from "@/i18n/cantons";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { getSecteursEnLigne } from "@/lib/secteursEnLigne";
import { etatCreation } from "@/lib/actions/creationEntreprise";
import { creationOuverte } from "@/lib/ouverture";
import { NavbarClient } from "@/components/NavbarClient";
import { CANTONS_SAISIE, SECTORS } from "@/lib/types";
import { ParcoursCreation } from "./ParcoursCreation";
import { IntroCreation } from "./IntroCreation";

export const dynamic = "force-dynamic";
export const generateMetadata = () => meta({ titre: "creation.metaTitre", indexer: false });

export default async function PageCreerEntreprise({ searchParams }: { searchParams: Promise<{ demande?: string; formulaire?: string }> }) {
  const { demande, formulaire } = await searchParams;
  // Vente en pause : les liens déjà connus de Google mènent à l'accueil.
  if (!creationOuverte) redirect("/");
  const [user, secteurs, etat, t, langue] = await Promise.all([getUser(), getSecteursEnLigne(), etatCreation(demande), tServeur(), langueDeLaPage()]);
  // Les noms complets de saisie (« Saint-Gall », « Bâle-Campagne »), pas les
  // abréviations d'affichage des fiches.
  const cantons = CANTONS_SAISIE
    .map(({ code, nom }) => ({ code, nom: nomCanton(code, langue, nom) }))
    .sort((a, b) => a.nom.localeCompare(b.nom, langue));

  return (
    <div style={{ minHeight: "100dvh", background: "var(--bg)" }}>
      <NavbarClient entreprise />
      <main style={{ maxWidth: 600, margin: "0 auto", padding: "28px 16px 64px" }}>
        <Link href="/pour-les-entreprises" style={{ fontSize: 13, color: "var(--text-muted)", textDecoration: "none" }}>
          {t("creation.retour")}
        </Link>
        <p style={{ marginTop: 18, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--brand)" }}>Workie Business</p>
        {/* Une première visite commence par l'introduction ; une demande en
            cours (code, attente, paiement) reprend directement son étape. */}
        {etat.etape === "formulaire" && !demande && formulaire !== "1"
          ? <IntroCreation />
          : <ParcoursCreation connecte={!!user} etatInitial={etat} secteurs={[...SECTORS]} enLigne={secteurs} cantons={cantons} />}
      </main>
    </div>
  );
}
