import { NavbarClient } from "@/components/NavbarClient";
import { Footer } from "@/components/Footer";
import { meta } from "@/i18n/meta";
import { langueDeLaPage } from "@/i18n/page";
import { revendicationOuverte, candidaturesOuvertes, publicationOffres } from "@/lib/ouverture";
import { libellePrix } from "@/lib/tarifs";
import { Section, VersionFaitFoi, PiedJuridique, styleTitre, styleDate } from "@/components/juridique/Juridique";
import { AGE_MINIMUM } from "@/lib/ageMinimum";

export const generateMetadata = () => meta({ titre: "juridique.cguTitre", description: "juridique.cguDescription", chemin: "/cgu" });

/**
 * Conditions générales d'utilisation.
 *
 * Le texte français fait foi. Chaque langue a son propre texte complet, écrit
 * pour être lu, plutôt qu'une suite de clés : un contrat se relit d'un bloc.
 * Toute modification se fait dans les deux versions à la fois.
 */
export default async function CGUPage() {
  const langue = await langueDeLaPage();
  return (
    <div style={{ background: "var(--bg)", minHeight: "100dvh" }}>
      <NavbarClient />
      <main style={{ maxWidth: 780, margin: "0 auto", padding: "48px 24px 100px" }}>
        {langue === "de" ? <CguDe /> : <CguFr />}
        <PiedJuridique autre="/confidentialite" />
      </main>
      <Footer />
    </div>
  );
}

const mail = <a href="mailto:contact@workie.ch" style={{ color: "var(--brand)" }}>contact@workie.ch</a>;

function CguFr() {
  return (
    <>
      <h1 style={styleTitre}>Conditions générales d&apos;utilisation</h1>
      <p style={styleDate}>Dernière mise à jour : 29 décembre 2026</p>

      <Section title="1. Présentation de Workie">
        <p>Workie est un catalogue en ligne des entreprises suisses : ce qu&apos;elles font, où elles se trouvent, dans quelle langue on y travaille, et leurs offres d&apos;emploi. Workie est exploité depuis la Suisse.</p>
        <p>Workie ne publie aucun avis, aucune note et aucun salaire. {candidaturesOuvertes ? "Les candidatures se font chez l'employeur, sur son site, ou sur Workie lorsque l'entreprise reçoit ses candidatures par Workie (formule Pro Max)." : "Les candidatures se font directement chez l'employeur, sur son propre site."}</p>
        <p>En accédant à la plateforme ou en créant un compte, vous acceptez les présentes CGU dans leur intégralité.</p>
      </Section>

      <Section title="2. Accès et inscription">
        <p>Le catalogue et les offres d&apos;emploi sont consultables sans compte. Sans compte, les entreprises et les offres que vous gardez sont enregistrées sur votre appareil uniquement.</p>
        <p>La création d&apos;un compte permet de retrouver vos favoris et vos offres enregistrées sur tous vos appareils, et donne accès aux notifications. Vous devez :</p>
        <ul>
          <li>Avoir au moins {AGE_MINIMUM} ans</li>
          <li>Fournir une adresse email valide et la confirmer</li>
          <li>Ne pas créer plusieurs comptes pour contourner les règles</li>
        </ul>
        <p>Les comptes entreprises (Business) sont réservés aux représentants habilités de la société concernée.</p>
      </Section>

      <Section title="3. Contenu des fiches">
        <p>Les fiches d&apos;entreprise sont établies par Workie à partir d&apos;informations publiques. Workie est indépendant des entreprises présentées : une fiche ne signifie ni partenariat ni accord de leur part. Les photos de couverture sont des photos d&apos;illustration. Les fiches sont factuelles : nom, secteur, lieu, langues de travail, description et adresse du site officiel. Une entreprise qui gère sa fiche peut la compléter elle-même.</p>
        <p>Une entreprise peut demander la correction ou la suppression de sa fiche, ou le retrait de ses offres, gratuitement et sans justification, en écrivant à {mail}.</p>
      </Section>

      <Section title="4. Offres d'emploi">
        <p>Les offres d&apos;emploi affichées sur Workie proviennent des employeurs : elles sont reprises de la page carrière de leur site officiel, avec un lien vers l&apos;offre d&apos;origine. Elles sont mises à jour chaque jour ; une offre retirée par l&apos;employeur est signalée comme clôturée.</p>
        <p>Les offres sont affichées dans la langue où l&apos;employeur les a publiées. Workie ne les traduit pas. Il en affiche un court extrait, raccourci et mis en forme automatiquement, avec un lien vers l&apos;offre d&apos;origine : seule l&apos;offre publiée par l&apos;employeur fait foi.</p>
        <p>Les offres sont lues par un robot qui se présente sous le nom WorkieSync. Il respecte les consignes que chaque site donne aux robots (robots.txt) et ne contourne aucune protection : un site qui refuse n&apos;est pas lu, et ses offres ne sont pas affichées.</p>
        <p>L&apos;affichage des offres est gratuit pour tous les employeurs. Workie ne vend pas la publication d&apos;offres d&apos;emploi et ne prend aucune commission sur une embauche.</p>
      </Section>

      <Section title="5. Comptes Business">
        <p>Les comptes Business permettent aux entreprises de :</p>
        <ul>
          {revendicationOuverte && <li>Gérer et tenir à jour leur fiche</li>}
          {publicationOffres && <li>Publier leurs offres d&apos;emploi</li>}
          <li>Diffuser des campagnes publicitaires</li>
        </ul>
        {revendicationOuverte && <p>La demande de gestion d&apos;une fiche est vérifiée avant d&apos;être accordée : par un code envoyé à une adresse email du domaine officiel de l&apos;entreprise, ou à la main par notre équipe.</p>}
      </Section>

      <Section title="6. Paiements">
        {revendicationOuverte && <p>La fiche de base est gratuite. Sa gestion par l&apos;entreprise est proposée par l&apos;abonnement Pro : {libellePrix("mensuel")} ou {libellePrix("annuel")}. L&apos;abonnement se renouvelle automatiquement pour la même durée et au même prix. Il se résilie à tout moment depuis l&apos;espace entreprise ; il reste actif jusqu&apos;à la fin de la période payée, qui n&apos;est pas remboursée.</p>}
        <p>Les campagnes publicitaires sont vendues au forfait, pour une durée de 7 à 90 jours, payée une fois, sans renouvellement. Le prix dépend de la durée et des cantons choisis ; il s&apos;affiche avant le paiement. Les annonces de postes ne sont pas acceptées.</p>
        <p>Les paiements sont traités par <strong>Stripe</strong>, prestataire de paiement sécurisé. Workie ne stocke aucune donnée bancaire. En cas de problème de paiement, écrivez à {mail}.</p>
        <p>Une campagne payée est diffusée aussitôt. Un filtre automatique contrôle les publicités à la création et refuse les contenus inappropriés (violence, haine, contenu sexuel, contenu illicite), et une publicité signalée par les visiteurs est suspendue le temps d&apos;un examen. Si elle est rétablie, elle retrouve les jours perdus pendant la suspension ; si elle est retirée, les jours non diffusés sont remboursés.</p>
        {candidaturesOuvertes && <p>L&apos;abonnement Pro Max ajoute à Pro la réception des candidatures sur Workie : {libellePrix("mensuel", "fr", "pro_max")} ou {libellePrix("annuel", "fr", "pro_max")}, aux mêmes conditions. Le passage de Pro à Pro Max se fait depuis l&apos;espace entreprise ; la différence pour la période en cours est facturée au prorata le jour même. Le retour à Pro prend effet aussitôt, et le montant payé en trop est déduit de la facture suivante.</p>}
        {candidaturesOuvertes && <p><strong>Réception des candidatures.</strong> Pour les candidatures reçues par Workie, l&apos;entreprise est responsable du traitement et Workie agit pour son compte comme sous-traitant, au sens de la loi fédérale sur la protection des données. Workie héberge les candidatures, les met à disposition des seules personnes qui gèrent la fiche, et les efface six mois après leur envoi ; Workie ne les utilise à aucune autre fin. L&apos;entreprise s&apos;engage à ne les traiter que pour le recrutement concerné, à en limiter l&apos;accès aux personnes qui en ont besoin et à répondre aux demandes des candidats qui la concernent. Workie informe l&apos;entreprise sans délai de toute violation de la sécurité des données touchant ses candidatures.</p>}
      </Section>

      <Section title="7. Propriété intellectuelle">
        <p>Le contenu de la plateforme (design, code, marque Workie) est protégé par le droit suisse de la propriété intellectuelle. Les noms, marques, visuels et offres d&apos;emploi des entreprises référencées appartiennent à leurs titulaires ; ils ne sont cités qu&apos;à des fins d&apos;information.</p>
        <p>Les visuels fournis par un annonceur restent sa propriété ; il accorde à Workie une licence d&apos;utilisation non exclusive, limitée à la diffusion de sa campagne.</p>
      </Section>

      <Section title="8. Limitation de responsabilité">
        <p>Workie rassemble des informations publiques et les tient à jour avec soin, sans garantir qu&apos;elles soient complètes ou exactes à tout instant. Les offres d&apos;emploi sont rédigées et gérées par les employeurs : Workie n&apos;est pas partie au processus de recrutement et ne peut être tenue responsable de son déroulement.</p>
      </Section>

      <Section title="9. Langues">
        <p>Workie est proposé en plusieurs langues. Les présentes CGU sont rédigées en français ; en cas de divergence entre les versions, seule la version française fait foi.</p>
      </Section>

      <Section title="10. Droit applicable">
        <p>Les présentes CGU sont régies par le droit suisse. Tout litige est soumis aux tribunaux du canton de Genève, sous réserve des dispositions impératives applicables au consommateur.</p>
      </Section>

      <Section title="11. Contact">
        <p>Pour toute question relative aux présentes CGU : {mail}</p>
      </Section>
    </>
  );
}

function CguDe() {
  return (
    <>
      <h1 style={styleTitre}>Allgemeine Nutzungsbedingungen</h1>
      <p style={styleDate}>Letzte Aktualisierung: 29. Dezember 2026</p>
      <VersionFaitFoi />

      <Section title="1. Was ist Workie">
        <p>Workie ist ein Online-Verzeichnis der Schweizer Unternehmen: was sie tun, wo sie sind, in welcher Sprache dort gearbeitet wird, und ihre Stellenangebote. Workie wird aus der Schweiz betrieben.</p>
        <p>Workie veröffentlicht keine Bewertungen, keine Noten und keine Löhne. {candidaturesOuvertes ? "Bewerbungen erfolgen beim Arbeitgeber auf dessen Website oder über Workie, wenn das Unternehmen Bewerbungen über Workie empfängt (Pro Max)." : "Bewerbungen erfolgen direkt beim Arbeitgeber, auf dessen eigener Website."}</p>
        <p>Mit dem Zugriff auf die Plattform oder der Erstellung eines Kontos akzeptieren Sie diese Nutzungsbedingungen vollständig.</p>
      </Section>

      <Section title="2. Zugang und Registrierung">
        <p>Das Verzeichnis und die Stellenangebote sind ohne Konto zugänglich. Ohne Konto werden die Unternehmen und Stellen, die Sie speichern, nur auf Ihrem Gerät gespeichert.</p>
        <p>Mit einem Konto finden Sie Ihre Favoriten und gespeicherten Stellen auf all Ihren Geräten wieder und erhalten Zugang zu den Benachrichtigungen. Sie müssen:</p>
        <ul>
          <li>Mindestens {AGE_MINIMUM} Jahre alt sein</li>
          <li>Eine gültige E-Mail-Adresse angeben und bestätigen</li>
          <li>Keine mehreren Konten erstellen, um die Regeln zu umgehen</li>
        </ul>
        <p>Unternehmenskonten (Business) sind berechtigten Vertreterinnen und Vertretern des betreffenden Unternehmens vorbehalten.</p>
      </Section>

      <Section title="3. Inhalt der Profile">
        <p>Die Unternehmensprofile werden von Workie auf Grundlage öffentlicher Informationen erstellt. Workie ist unabhängig von den vorgestellten Unternehmen: Ein Profil bedeutet weder eine Partnerschaft noch deren Zustimmung. Die Titelbilder sind Symbolbilder. Die Profile sind sachlich: Name, Branche, Ort, Arbeitssprachen, Beschreibung und Adresse der offiziellen Website. Ein Unternehmen, das sein Profil verwaltet, kann es selbst ergänzen.</p>
        <p>Ein Unternehmen kann die Korrektur oder Entfernung seines Profils oder seiner Stellen verlangen, kostenlos und ohne Begründung, indem es an {mail} schreibt.</p>
      </Section>

      <Section title="4. Stellenangebote">
        <p>Die auf Workie angezeigten Stellenangebote stammen von den Arbeitgebern: Sie werden von der Karriereseite ihrer offiziellen Website übernommen, mit einem Link zum ursprünglichen Inserat. Sie werden täglich aktualisiert; ein vom Arbeitgeber zurückgezogenes Inserat wird als besetzt gekennzeichnet.</p>
        <p>Die Inserate werden in der Sprache angezeigt, in der der Arbeitgeber sie veröffentlicht hat. Workie übersetzt sie nicht. Es zeigt einen kurzen, automatisch gekürzten und formatierten Auszug mit Link zum Originalinserat: Massgebend ist allein das Inserat des Arbeitgebers.</p>
        <p>Die Stellen werden von einem Bot gelesen, der sich als WorkieSync zu erkennen gibt. Er hält sich an die Vorgaben, die jede Website für Bots macht (robots.txt), und umgeht keinen Schutz: Eine Website, die ablehnt, wird nicht gelesen, und ihre Stellen werden nicht angezeigt.</p>
        <p>Die Anzeige der Stellen ist für alle Arbeitgeber kostenlos. Workie verkauft keine Veröffentlichung von Stelleninseraten und erhält keine Provision für eine Anstellung.</p>
      </Section>

      <Section title="5. Business-Konten">
        <p>Mit Business-Konten können Unternehmen:</p>
        <ul>
          {revendicationOuverte && <li>Ihr Profil verwalten und aktuell halten</li>}
          {publicationOffres && <li>Ihre Stellenangebote veröffentlichen</li>}
          <li>Werbekampagnen schalten</li>
        </ul>
        {revendicationOuverte && <p>Die Anfrage zur Verwaltung eines Profils wird geprüft, bevor sie gewährt wird: mit einem Code, der an eine E-Mail-Adresse der offiziellen Domain des Unternehmens gesendet wird, oder von Hand durch unser Team.</p>}
      </Section>

      <Section title="6. Zahlungen">
        {revendicationOuverte && <p>Das Basisprofil ist kostenlos. Seine Verwaltung durch das Unternehmen wird im Pro-Abo angeboten: {libellePrix("mensuel", "de")} oder {libellePrix("annuel", "de")}. Das Abo verlängert sich automatisch um dieselbe Dauer zum selben Preis. Es kann jederzeit im Unternehmensbereich gekündigt werden; es bleibt bis zum Ende der bezahlten Periode aktiv, die nicht zurückerstattet wird.</p>}
        <p>Werbekampagnen werden pauschal verkauft, für eine Dauer von 7 bis 90 Tagen, einmalig bezahlt, ohne Verlängerung. Der Preis hängt von der Dauer und den gewählten Kantonen ab; er wird vor der Zahlung angezeigt. Stelleninserate sind nicht zugelassen.</p>
        <p>Zahlungen werden von <strong>Stripe</strong> abgewickelt, einem sicheren Zahlungsdienstleister. Workie speichert keine Bankdaten. Bei Zahlungsproblemen schreiben Sie an {mail}.</p>
        <p>Eine bezahlte Kampagne wird sofort ausgespielt. Ein automatischer Filter prüft Werbungen bei der Erstellung und lehnt unangemessene Inhalte ab (Gewalt, Hass, sexuelle oder rechtswidrige Inhalte), und eine von Besucherinnen und Besuchern gemeldete Werbung wird für die Dauer einer Prüfung ausgesetzt. Wird sie wieder freigegeben, erhält sie die während der Aussetzung verlorenen Tage zurück; wird sie entfernt, werden die nicht ausgespielten Tage zurückerstattet.</p>
        {candidaturesOuvertes && <p>Das Pro-Max-Abo ergänzt Pro um den Empfang von Bewerbungen auf Workie: {libellePrix("mensuel", "de", "pro_max")} oder {libellePrix("annuel", "de", "pro_max")}, zu denselben Bedingungen. Der Wechsel von Pro zu Pro Max erfolgt im Unternehmensbereich; die Differenz für die laufende Periode wird am selben Tag anteilig verrechnet. Die Rückkehr zu Pro wirkt sofort, zu viel Bezahltes wird mit der nächsten Rechnung verrechnet.</p>}
        {candidaturesOuvertes && <p><strong>Empfang von Bewerbungen.</strong> Für Bewerbungen, die über Workie eingehen, ist das Unternehmen Verantwortlicher, und Workie handelt in seinem Auftrag als Auftragsbearbeiter im Sinne des Bundesgesetzes über den Datenschutz. Workie speichert die Bewerbungen, stellt sie nur den Personen zur Verfügung, die das Profil verwalten, und löscht sie sechs Monate nach dem Versand; Workie verwendet sie zu keinem anderen Zweck. Das Unternehmen verpflichtet sich, sie nur für die betreffende Stellenbesetzung zu bearbeiten, den Zugang auf die Personen zu beschränken, die ihn benötigen, und Anfragen der Bewerbenden zu beantworten, die es betreffen. Workie informiert das Unternehmen unverzüglich über jede Verletzung der Datensicherheit, die seine Bewerbungen betrifft.</p>}
      </Section>

      <Section title="7. Geistiges Eigentum">
        <p>Die Inhalte der Plattform (Design, Code, Marke Workie) sind durch das schweizerische Immaterialgüterrecht geschützt. Namen, Marken, Bilder und Stellenangebote der aufgeführten Unternehmen gehören ihren Inhabern; sie werden nur zu Informationszwecken genannt.</p>
        <p>Von einem Werbekunden gelieferte Bilder bleiben sein Eigentum; er gewährt Workie eine nicht ausschliessliche Nutzungslizenz, beschränkt auf die Ausspielung seiner Kampagne.</p>
      </Section>

      <Section title="8. Haftungsbeschränkung">
        <p>Workie sammelt öffentliche Informationen und hält sie sorgfältig aktuell, ohne zu garantieren, dass sie jederzeit vollständig oder richtig sind. Die Stellenangebote werden von den Arbeitgebern verfasst und verwaltet: Workie ist nicht Partei des Rekrutierungsprozesses und kann für dessen Ablauf nicht haftbar gemacht werden.</p>
      </Section>

      <Section title="9. Sprachen">
        <p>Workie wird in mehreren Sprachen angeboten. Diese Nutzungsbedingungen sind auf Französisch verfasst; bei Abweichungen zwischen den Fassungen ist allein die französische Fassung massgebend.</p>
      </Section>

      <Section title="10. Anwendbares Recht">
        <p>Diese Nutzungsbedingungen unterstehen schweizerischem Recht. Streitigkeiten unterliegen der Zuständigkeit der Gerichte des Kantons Genf, vorbehaltlich zwingender Bestimmungen zum Schutz der Konsumentinnen und Konsumenten.</p>
      </Section>

      <Section title="11. Kontakt">
        <p>Für Fragen zu diesen Nutzungsbedingungen: {mail}</p>
      </Section>
    </>
  );
}
