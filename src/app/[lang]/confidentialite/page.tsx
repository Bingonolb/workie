import { NavbarClient } from "@/components/NavbarClient";
import { Footer } from "@/components/Footer";
import { meta } from "@/i18n/meta";
import { langueDeLaPage } from "@/i18n/page";
import { candidaturesOuvertes } from "@/lib/ouverture";
import { Section, VersionFaitFoi, PiedJuridique, styleTitre, styleDate } from "@/components/juridique/Juridique";

export const generateMetadata = () => meta({ titre: "juridique.confidentialiteTitre", description: "juridique.confidentialiteDescription", chemin: "/confidentialite" });

/**
 * Politique de confidentialité.
 *
 * Elle décrit ce que le site fait réellement, vérifié dans le code : chaque
 * donnée, chaque prestataire, chaque stockage dans le navigateur. Toute
 * nouvelle collecte, tout nouveau prestataire s'ajoute ici, dans les deux
 * langues. Le texte français fait foi.
 */
export default async function ConfidentialitePage() {
  const langue = await langueDeLaPage();
  return (
    <div style={{ background: "var(--bg)", minHeight: "100dvh" }}>
      <NavbarClient />
      <main style={{ maxWidth: 780, margin: "0 auto", padding: "48px 24px 100px" }}>
        {langue === "de" ? <ConfidentialiteDe /> : <ConfidentialiteFr />}
        <PiedJuridique autre="/cgu" />
      </main>
      <Footer />
    </div>
  );
}

const mail = <a href="mailto:contact@workie.ch" style={{ color: "var(--brand)" }}>contact@workie.ch</a>;
const lienPfpdt = (texte: string) => <a href="https://www.edoeb.admin.ch" target="_blank" rel="noopener noreferrer" style={{ color: "var(--brand)" }}>{texte}</a>;

function ConfidentialiteFr() {
  return (
    <>
      <h1 style={styleTitre}>Politique de confidentialité</h1>
      <p style={styleDate}>Dernière mise à jour : 29 décembre 2026, établie selon la LPD (loi fédérale sur la protection des données)</p>

      <Section title="1. Responsable du traitement">
        <p>Workie, Suisse. {mail}</p>
      </Section>

      <Section title="2. Données collectées">
        <p><strong>Données de compte</strong> : adresse email, prénom et nom, canton, année de naissance, date de création du compte. Avec la connexion Google, Google nous transmet votre nom et votre adresse email.</p>
        <p><strong>Données de profil</strong> : nom complet et canton, modifiables depuis votre profil.</p>
        <p><strong>Données d&apos;usage</strong> : entreprises mises en favori, offres d&apos;emploi enregistrées, fiches consultées, clics vers les offres d&apos;emploi. Elles servent votre compte et, sous forme de totaux, les statistiques montrées aux entreprises. Votre identité ne leur est jamais communiquée, et rien n&apos;est affiché aux autres visiteurs.</p>
        <p><strong>Données techniques</strong> : adresse IP, utilisée pour la prévention des abus et une localisation approximative (canton, ville) ; type de navigateur. Notre base de données ne garde pas votre adresse IP : les statistiques de visite et de publicité reposent sur une empreinte chiffrée qui change chaque jour. Si vous êtes connecté, une visite est rattachée à votre compte, et effacée avec lui.</p>
        <p><strong>Gestion d&apos;une fiche d&apos;entreprise</strong> : prénom, nom, fonction, e-mail et téléphone professionnels de la personne qui demande à gérer ou à créer une fiche. Ils servent uniquement à vérifier son lien avec l&apos;entreprise et à la contacter à ce sujet. Seule l&apos;équipe de Workie y a accès, ils ne sont jamais publiés, et ils sont effacés avec le compte. Seuls nos prestataires de paiement et d&apos;envoi d&apos;e-mails reçoivent l&apos;adresse nécessaire à leur service.</p>
        <p><strong>Données de paiement</strong> : traitées exclusivement par Stripe. Workie ne stocke aucun numéro de carte bancaire.</p>
        <p><strong>Personnes citées dans une offre d&apos;emploi</strong> : Workie affiche de courts extraits d&apos;offres publiées par les employeurs. Un filtre automatique en retire les noms de contact, les e-mails et les numéros de téléphone. S&apos;il en restait un, la personne concernée peut demander son retrait à {mail}.</p>
      </Section>

      <Section title="3. Sans compte">
        <p>Sans compte, les entreprises et les offres que vous gardez, vos recherches récentes, le thème et la langue choisis sont enregistrés uniquement dans votre navigateur. Workie n&apos;en reçoit pas de copie. Vous les effacez en effaçant les données du site dans votre navigateur.</p>
      </Section>

      <Section title="4. Finalités du traitement">
        <ul>
          <li>Fourniture et amélioration des services Workie</li>
          <li>Authentification et sécurité des comptes</li>
          <li>Prévention de la fraude et des créations de comptes automatisées</li>
          <li>Envoi des e-mails liés à votre compte (confirmation d&apos;adresse, mot de passe, bienvenue, gestion d&apos;une fiche d&apos;entreprise)</li>
          <li>Traitement des paiements</li>
          <li>Détection et correction des erreurs techniques</li>
          <li>Respect de nos obligations légales</li>
        </ul>
      </Section>

      <Section title="5. Ce qui reste privé">
        <p>Workie ne publie aucun avis et aucune note : rien de ce que vous faites sur le site n&apos;est visible par les autres visiteurs.</p>
        <p>Vos favoris, vos offres enregistrées et les fiches que vous consultez ne sont lisibles que par vous, depuis votre compte. Les statistiques de consultation remises aux entreprises sont agrégées et ne permettent pas de vous identifier.</p>
      </Section>

      <Section title="6. Partage des données">
        <p>Workie ne vend jamais vos données personnelles. Les données peuvent être traitées par les prestataires suivants, uniquement pour le service qu&apos;ils rendent :</p>
        <ul>
          <li><strong>Supabase</strong> : base de données et authentification, serveurs en Irlande (UE)</li>
          <li><strong>Vercel</strong> : hébergement du site, fonctions exécutées en Irlande (UE)</li>
          <li><strong>Stripe</strong> : paiements, certifié PCI DSS</li>
          <li><strong>Resend</strong> : envoi des e-mails du site</li>
          <li><strong>Sentry</strong> : rapports d&apos;erreurs techniques et mesures de rapidité, sans enregistrement de vos sessions</li>
          <li><strong>Upstash</strong> : protection contre les demandes répétées, qui compte brièvement les demandes par adresse IP</li>
          <li><strong>Google</strong> : seulement si vous choisissez de vous connecter avec Google</li>
          <li><strong>OpenAI</strong> : contrôle automatique du texte et du visuel des publicités, à leur création</li>
          <li><strong>Infomaniak</strong> : messagerie de contact@workie.ch, en Suisse</li>
        </ul>
        <p>Vercel, Stripe, Resend, Sentry, OpenAI, Google, Upstash et Supabase sont des sociétés des États-Unis ou y font appel : des données peuvent y être traitées, dans les limites du service rendu et de leurs engagements contractuels de protection des données.</p>
        {candidaturesOuvertes && <p><strong>Candidatures envoyées sur Workie.</strong> Quand vous postulez à une offre par Workie, nous transmettons à l&apos;entreprise concernée ce que vous saisissez (nom, e-mail, téléphone, message), votre CV et, si vous en joignez une, votre lettre de motivation. Seules les personnes qui gèrent la fiche de cette entreprise y ont accès ; Workie ne les lit pas, ne les analyse pas et ne les transmet à personne d&apos;autre ; pour l&apos;assistance, l&apos;équipe de Workie ne voit que votre nom, l&apos;offre et l&apos;étape du dossier, jamais vos documents, vos coordonnées ni votre message. Chaque ouverture d&apos;un document est inscrite, et vous voyez dans « Mes candidatures » si l&apos;entreprise a ouvert votre dossier. Pour ces candidatures, l&apos;entreprise est responsable du traitement, et Workie le sous-traitant qui les héberge pour elle.</p>}
      </Section>

      <Section title="7. Cookies et stockage dans le navigateur">
        <p>Workie utilise uniquement des cookies <strong>essentiels au fonctionnement</strong> de la plateforme :</p>
        <ul>
          <li>Cookie de session d&apos;authentification (Supabase Auth), si vous êtes connecté</li>
          <li>Cookie de langue (<code>workie_langue</code>), qui garde la langue choisie pendant un an</li>
          <li>Cookie <code>wk_consent</code>, qui retient pendant un an que vous avez lu le message sur les cookies</li>
        </ul>
        <p>Le thème, les recherches récentes et, sans compte, vos favoris et offres enregistrées sont gardés dans le stockage local du navigateur.</p>
        <p>Aucun cookie publicitaire ou de tracking tiers n&apos;est utilisé.</p>
      </Section>

      <Section title="8. Conservation des données">
        <ul>
          <li><strong>Compte actif</strong> : données conservées tant que le compte existe</li>
          <li><strong>Compte supprimé</strong> : favoris, offres enregistrées et historique de consultation effacés aussitôt. Des copies de sauvegarde peuvent subsister jusqu&apos;à 30 jours. Les pièces de paiement sont gardées pendant la durée légale</li>
          <li><strong>Données du navigateur</strong> : conservées sur votre appareil jusqu&apos;à ce que vous les effaciez</li>
        </ul>
        {candidaturesOuvertes && <p>Une candidature, avec son CV et sa lettre de motivation, est effacée automatiquement six mois après son envoi. Vous pouvez la retirer plus tôt depuis « Mes candidatures » : elle est alors effacée tout de suite, documents compris. Les documents sont conservés dans un espace privé, hébergé dans l&apos;Union européenne, sans aucun lien public.</p>}
      </Section>

      <Section title="9. Vos droits">
        <p>Selon la LPD, vous disposez des droits suivants :</p>
        <ul>
          <li><strong>Accès</strong> : obtenir une copie de vos données</li>
          <li><strong>Rectification</strong> : corriger des données inexactes</li>
          <li><strong>Suppression</strong> : supprimer votre compte et vos données</li>
          <li><strong>Portabilité</strong> : recevoir vos données dans un format structuré</li>
          <li><strong>Opposition</strong> : vous opposer à certains traitements</li>
        </ul>
        <p>Depuis les réglages de votre profil, vous pouvez télécharger l&apos;ensemble de vos données ou supprimer votre compte vous-même. Pour toute autre demande : {mail}, réponse sous 30 jours.</p>
      </Section>

      <Section title="10. Sécurité">
        <p>Vos données sont chiffrées en transit (HTTPS/TLS) et au repos. L&apos;accès à la base de données est contrôlé par des politiques de sécurité strictes (Row Level Security). Les mots de passe sont hachés et jamais stockés en clair.</p>
      </Section>

      <Section title="11. Langues">
        <p>Cette politique est rédigée en français ; en cas de divergence entre les versions, seule la version française fait foi.</p>
      </Section>

      <Section title="12. Contact et réclamations">
        <p>Pour toute question sur vos données : {mail}</p>
        <p>Si vous estimez que vos droits ne sont pas respectés, vous pouvez déposer une réclamation auprès du {lienPfpdt("Préposé fédéral à la protection des données et à la transparence (PFPDT)")}.</p>
      </Section>
    </>
  );
}

function ConfidentialiteDe() {
  return (
    <>
      <h1 style={styleTitre}>Datenschutzerklärung</h1>
      <p style={styleDate}>Letzte Aktualisierung: 29. Dezember 2026, erstellt nach dem DSG (Bundesgesetz über den Datenschutz)</p>
      <VersionFaitFoi />

      <Section title="1. Verantwortliche Stelle">
        <p>Workie, Schweiz. {mail}</p>
      </Section>

      <Section title="2. Erhobene Daten">
        <p><strong>Kontodaten</strong>: E-Mail-Adresse, Vor- und Nachname, Kanton, Geburtsjahr, Erstellungsdatum des Kontos. Bei der Anmeldung mit Google übermittelt uns Google Ihren Namen und Ihre E-Mail-Adresse.</p>
        <p><strong>Profildaten</strong>: vollständiger Name und Kanton, in Ihrem Profil änderbar.</p>
        <p><strong>Nutzungsdaten</strong>: als Favoriten gespeicherte Unternehmen, gespeicherte Stellenangebote, besuchte Profile, Klicks zu den Stellenangeboten. Sie dienen Ihrem Konto und, als Gesamtzahlen, den Statistiken für Unternehmen. Ihre Identität wird diesen nie mitgeteilt, und nichts wird anderen Besucherinnen und Besuchern angezeigt.</p>
        <p><strong>Technische Daten</strong>: IP-Adresse, verwendet zur Missbrauchsverhinderung und für eine ungefähre Lokalisierung (Kanton, Ort); Browsertyp. Unsere Datenbank speichert Ihre IP-Adresse nicht: Die Besuchs- und Werbestatistiken beruhen auf einem verschlüsselten Fingerabdruck, der sich täglich ändert. Wenn Sie angemeldet sind, wird ein Besuch Ihrem Konto zugeordnet und mit ihm gelöscht.</p>
        <p><strong>Verwaltung eines Unternehmensprofils</strong>: Vorname, Nachname, Funktion, geschäftliche E-Mail-Adresse und Telefonnummer der Person, die die Verwaltung oder Erstellung eines Profils beantragt. Sie dienen nur dazu, ihre Verbindung zum Unternehmen zu prüfen und sie dazu zu kontaktieren. Nur das Team von Workie hat Zugriff darauf, sie werden nie veröffentlicht und mit dem Konto gelöscht. Nur unsere Dienstleister für Zahlung und E-Mail-Versand erhalten die dafür nötige Adresse.</p>
        <p><strong>Zahlungsdaten</strong>: ausschliesslich von Stripe verarbeitet. Workie speichert keine Kreditkartennummern.</p>
        <p><strong>In einem Inserat genannte Personen</strong>: Workie zeigt kurze Auszüge aus Inseraten, die Arbeitgeber veröffentlicht haben. Ein automatischer Filter entfernt Kontaktnamen, E-Mail-Adressen und Telefonnummern daraus. Sollte dennoch eine Angabe stehen bleiben, kann die betroffene Person die Entfernung verlangen: {mail}.</p>
      </Section>

      <Section title="3. Ohne Konto">
        <p>Ohne Konto werden die Unternehmen und Stellen, die Sie speichern, Ihre letzten Suchen sowie das gewählte Design und die gewählte Sprache nur in Ihrem Browser gespeichert. Workie erhält davon keine Kopie. Sie löschen sie, indem Sie die Websitedaten in Ihrem Browser löschen.</p>
      </Section>

      <Section title="4. Zwecke der Bearbeitung">
        <ul>
          <li>Bereitstellung und Verbesserung der Dienste von Workie</li>
          <li>Authentifizierung und Sicherheit der Konten</li>
          <li>Verhinderung von Betrug und automatisierten Kontoerstellungen</li>
          <li>Versand der E-Mails zu Ihrem Konto (Adressbestätigung, Passwort, Willkommen, Verwaltung eines Unternehmensprofils)</li>
          <li>Abwicklung der Zahlungen</li>
          <li>Erkennung und Behebung technischer Fehler</li>
          <li>Erfüllung unserer gesetzlichen Pflichten</li>
        </ul>
      </Section>

      <Section title="5. Was privat bleibt">
        <p>Workie veröffentlicht keine Bewertungen und keine Noten: Nichts, was Sie auf der Website tun, ist für andere Besucherinnen und Besucher sichtbar.</p>
        <p>Ihre Favoriten, Ihre gespeicherten Stellen und die Profile, die Sie besuchen, sind nur für Sie in Ihrem Konto lesbar. Die Besuchsstatistiken, die Unternehmen erhalten, sind zusammengefasst und lassen keine Rückschlüsse auf Ihre Person zu.</p>
      </Section>

      <Section title="6. Weitergabe der Daten">
        <p>Workie verkauft Ihre Personendaten nie. Die Daten können von folgenden Dienstleistern bearbeitet werden, ausschliesslich für die Leistung, die sie erbringen:</p>
        <ul>
          <li><strong>Supabase</strong>: Datenbank und Authentifizierung, Server in Irland (EU)</li>
          <li><strong>Vercel</strong>: Hosting der Website, Funktionen in Irland (EU) ausgeführt</li>
          <li><strong>Stripe</strong>: Zahlungen, PCI-DSS-zertifiziert</li>
          <li><strong>Resend</strong>: Versand der E-Mails der Website</li>
          <li><strong>Sentry</strong>: Berichte über technische Fehler und Messungen der Geschwindigkeit, ohne Aufzeichnung Ihrer Sitzungen</li>
          <li><strong>Upstash</strong>: Schutz vor wiederholten Anfragen, zählt kurzzeitig die Anfragen pro IP-Adresse</li>
          <li><strong>Google</strong>: nur wenn Sie sich mit Google anmelden</li>
          <li><strong>OpenAI</strong>: automatische Prüfung von Text und Bild der Werbungen bei ihrer Erstellung</li>
          <li><strong>Infomaniak</strong>: E-Mail-Postfach contact@workie.ch, in der Schweiz</li>
        </ul>
        <p>Vercel, Stripe, Resend, Sentry, OpenAI, Google, Upstash und Supabase sind Unternehmen aus den USA oder arbeiten mit solchen: Daten können dort bearbeitet werden, im Rahmen der erbrachten Leistung und ihrer vertraglichen Datenschutzpflichten.</p>
        {candidaturesOuvertes && <p><strong>Über Workie versandte Bewerbungen.</strong> Wenn Sie sich über Workie auf eine Stelle bewerben, übermitteln wir dem betreffenden Unternehmen Ihre Angaben (Name, E-Mail, Telefon, Nachricht), Ihren Lebenslauf und, falls beigelegt, Ihr Motivationsschreiben. Nur die Personen, die das Profil dieses Unternehmens verwalten, haben Zugang; Workie liest sie nicht, wertet sie nicht aus und gibt sie an niemanden weiter; für den Support sieht das Workie-Team nur Ihren Namen, die Stelle und den Stand des Dossiers, nie Ihre Unterlagen, Kontaktangaben oder Nachricht. Jedes Öffnen eines Dokuments wird protokolliert, und Sie sehen unter «Meine Bewerbungen», ob das Unternehmen Ihr Dossier geöffnet hat. Für diese Bewerbungen ist das Unternehmen Verantwortlicher und Workie der Auftragsbearbeiter, der sie für das Unternehmen speichert.</p>}
      </Section>

      <Section title="7. Cookies und Speicherung im Browser">
        <p>Workie verwendet ausschliesslich <strong>für den Betrieb notwendige</strong> Cookies:</p>
        <ul>
          <li>Sitzungscookie der Authentifizierung (Supabase Auth), wenn Sie angemeldet sind</li>
          <li>Sprachcookie (<code>workie_langue</code>), das die gewählte Sprache ein Jahr lang speichert</li>
          <li>Cookie <code>wk_consent</code>, das sich ein Jahr lang merkt, dass Sie den Cookie-Hinweis gelesen haben</li>
        </ul>
        <p>Das Design, die letzten Suchen und, ohne Konto, Ihre Favoriten und gespeicherten Stellen werden im lokalen Speicher des Browsers abgelegt.</p>
        <p>Es werden keine Werbe- oder Tracking-Cookies von Dritten verwendet.</p>
      </Section>

      <Section title="8. Aufbewahrung der Daten">
        <ul>
          <li><strong>Aktives Konto</strong>: Daten werden aufbewahrt, solange das Konto besteht</li>
          <li><strong>Gelöschtes Konto</strong>: Favoriten, gespeicherte Stellen und Besuchsverlauf werden sofort gelöscht. Sicherungskopien können bis zu 30 Tage bestehen bleiben. Zahlungsbelege werden während der gesetzlichen Frist aufbewahrt</li>
          <li><strong>Daten im Browser</strong>: bleiben auf Ihrem Gerät, bis Sie sie löschen</li>
        </ul>
        {candidaturesOuvertes && <p>Eine Bewerbung wird mit Lebenslauf und Motivationsschreiben sechs Monate nach dem Versand automatisch gelöscht. Sie können sie unter «Meine Bewerbungen» früher zurückziehen: Sie wird dann sofort gelöscht, Dokumente inbegriffen. Die Dokumente werden in einem privaten Speicher in der Europäischen Union aufbewahrt, ohne öffentlichen Link.</p>}
      </Section>

      <Section title="9. Ihre Rechte">
        <p>Gemäss DSG haben Sie folgende Rechte:</p>
        <ul>
          <li><strong>Auskunft</strong>: eine Kopie Ihrer Daten erhalten</li>
          <li><strong>Berichtigung</strong>: unrichtige Daten korrigieren</li>
          <li><strong>Löschung</strong>: Ihr Konto und Ihre Daten löschen</li>
          <li><strong>Datenübertragbarkeit</strong>: Ihre Daten in einem strukturierten Format erhalten</li>
          <li><strong>Widerspruch</strong>: bestimmten Bearbeitungen widersprechen</li>
        </ul>
        <p>In den Einstellungen Ihres Profils können Sie alle Ihre Daten herunterladen oder Ihr Konto selbst löschen. Für alle anderen Anliegen: {mail}, Antwort innert 30 Tagen.</p>
      </Section>

      <Section title="10. Sicherheit">
        <p>Ihre Daten werden bei der Übertragung (HTTPS/TLS) und im Ruhezustand verschlüsselt. Der Zugriff auf die Datenbank wird durch strenge Sicherheitsrichtlinien (Row Level Security) kontrolliert. Passwörter werden gehasht und nie im Klartext gespeichert.</p>
      </Section>

      <Section title="11. Sprachen">
        <p>Diese Datenschutzerklärung ist auf Französisch verfasst; bei Abweichungen zwischen den Fassungen ist allein die französische Fassung massgebend.</p>
      </Section>

      <Section title="12. Kontakt und Beschwerden">
        <p>Für Fragen zu Ihren Daten: {mail}</p>
        <p>Wenn Sie der Ansicht sind, dass Ihre Rechte nicht gewahrt werden, können Sie beim {lienPfpdt("Eidgenössischen Datenschutz- und Öffentlichkeitsbeauftragten (EDÖB)")} Beschwerde einreichen.</p>
      </Section>
    </>
  );
}
