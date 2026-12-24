/**
 * Les métiers précis que les gens tapent dans Google (« infirmier Genève »,
 * « Pflegefachfrau Zürich »), et comment les reconnaître dans le titre d'une
 * offre. Chacun a sa page, en Suisse et dans chaque canton qui a assez d'offres.
 *
 * Volontairement plus strict que la recherche d'Explorer (rechercheOffres.ts) :
 * une recherche peut proposer large, une page qui s'appelle « Comptable » ne
 * doit montrer que des comptables.
 *
 * `re` et `sauf` s'appliquent à `titre_norm` (minuscules, sans accents), dans
 * la base comme ici : rester sur ce que JavaScript et Postgres lisent pareil
 * (\b est traduit par motifSql). `q` est la recherche ouverte dans Explorer.
 * `contrat` : l'offre se reconnaît à son contrat, plus sûr que son titre.
 * `nu` : le nom suffit au titre (« Stage Vaud », pas « Emploi Stage Vaud »).
 */
export type Poste = { slug: string; fr: string; de: string; re: string; sauf?: string; q?: string; contrat?: string; nu?: boolean };

const P = (slug: string, fr: string, de: string, re: string, plus: { sauf?: string; q?: string; contrat?: string; nu?: boolean } = {}): Poste => ({ slug, fr, de, re, ...plus });

export const POSTES: Poste[] = [
  // Santé et social
  P("infirmier", "Infirmier / Infirmière", "Pflegefachfrau / Pflegefachmann", String.raw`\binfirmi|\bpflegefach(frau|mann|person)|\bregistered nurse|\binfermier`),
  P("assc", "ASSC, soins et santé communautaire", "Fachfrau / Fachmann Gesundheit (FaGe)", String.raw`\bassc\b|\bfage\b|assistant.{0,6} en soins|fach(frau|mann|person).{0,12} gesundheit`, { q: "assc" }),
  P("aide-soignant", "Aide-soignant / Aide-soignante", "Pflegehelferin / Pflegehelfer", String.raw`aide.soignant|\bpflegehelf|\bpflegeassist|auxiliaire de sante`),
  P("medecin", "Médecin", "Ärztin / Arzt", String.raw`\bmedecin|\b(assistenz|ober|fach|haus|chef|kader|spital)?arzt(in)?\b`, { sauf: String.raw`secretaire|sekretar|assistant` }),
  P("assistant-medical", "Assistant médical / Assistante médicale", "Medizinische Praxisassistentin (MPA)", String.raw`assistant.{0,6} medical|\bmpa\b|\bmedizinische.{0,6} praxisassist`),
  P("pharmacien", "Pharmacien / Pharmacienne", "Apothekerin / Apotheker", String.raw`\bpharmacien|\bapotheker`),
  P("assistant-en-pharmacie", "Assistant / Assistante en pharmacie", "Pharma-Assistentin / Pharma-Assistent", String.raw`(assistant|gestionnaire|preparat).{0,12} en pharmacie|pharma.?assist|fach(frau|mann|person).{0,10} apotheke`),
  P("assistant-dentaire", "Assistant / Assistante dentaire", "Dentalassistentin / Dentalassistent", String.raw`assistant.{0,6} dentaire|\bdentalassist`, { sauf: "enseignant" }),
  P("physiotherapeute", "Physiothérapeute", "Physiotherapeutin / Physiotherapeut", "physiotherap"),
  P("laborantin", "Laborantin / Laborantine", "Laborantin / Laborant", String.raw`\blaborant|\blaborist|technicien.{0,8} (de |en )(laboratoire|analyses)`),
  P("educateur", "Éducateur / Éducatrice", "Sozialpädagogin, Fachperson Betreuung", String.raw`\beducat(eur|rice)|\bsozialpadagog|\bfach(frau|mann|person).{0,8} (kinder|betreuung)|\berzieher|assistant.{0,6} socio.?educ|\bfabe\b|\bkinderbetreu`),
  P("assistant-social", "Assistant social / Assistante sociale", "Sozialarbeiterin / Sozialarbeiter", String.raw`assistant.{0,6} sociaux|assistant.{0,6} sociale?\b|\bsozialarbeit`),
  P("enseignant", "Enseignant / Enseignante", "Lehrerin / Lehrer, Lehrperson", String.raw`\benseignant|\blehrer|\blehrperson|\bteacher|\bprofesseu|\blehrkraft`),
  // Vente et clientèle
  P("vendeur", "Vendeur / Vendeuse", "Verkäuferin / Verkäufer", String.raw`\bvendeu|\bverkaufer|\bfachverkaufer|\bverkaufsberat|\bverkaufsmitarbeit|conseill.{0,8} de vente|\bsales (advisor|associate|assistant)|detailhandelsfach|gestionnaire.{0,8} commerce de detail|mitarbeiter.{0,8} verkauf`),
  P("caissier", "Caissier / Caissière", "Kassiererin / Kassierer", String.raw`\bcaissi|\bkassier|mitarbeit.{0,10} kasse`),
  P("gerant-de-magasin", "Gérant / Gérante de magasin", "Filialleiterin / Filialleiter", String.raw`gerant.{0,12} (de )?(magasin|filiale|succursale)|\bfilialleit|\bstore manager|\bmarktleit|responsable de magasin`, { q: "gérant magasin" }),
  P("conseiller-clientele", "Conseiller / Conseillère clientèle", "Kundenberaterin / Kundenberater", String.raw`conseill.{0,10} (a la |a )?client|\bkundenberat|\bkundenbetreu|\bclient advisor|\brelationship manager`, { q: "conseiller client" }),
  P("conseiller-en-assurance", "Conseiller / Conseillère en assurance", "Versicherungsberaterin / Versicherungsberater", String.raw`conseill.{0,14} (en )?(assurance|prevoyance)|\bversicherungsberat|\bversicherungs.{0,6}vorsorge`, { q: "conseiller assurance" }),
  P("service-client", "Service client et call center", "Kundendienst und Contact Center", String.raw`call.?cent|contact cent|\bcustomer (service|care)|\bkundendienst|service client`, { sauf: "horlog", q: "service client" }),
  // Bureau, finance, droit
  P("comptable", "Comptable", "Buchhalterin / Buchhalter", String.raw`\bcomptable|\bcomptabilite|\bbuchhalt|\baccountant|\bfinanzbuchhalt|\baide.comptable`),
  P("controleur-de-gestion", "Contrôleur / Contrôleuse de gestion", "Controllerin / Controller", String.raw`controleu.{0,12} de gestion|\bcontroller`),
  P("auditeur", "Auditeur / Auditrice", "Wirtschaftsprüferin / Auditor", String.raw`\baudit(eur|rice)|\bauditor|wirtschaftspruf|\baudit (senior|manager|associate|assistant)`),
  P("employe-de-commerce", "Employé / Employée de commerce", "Kauffrau / Kaufmann (KV)", String.raw`\bemploye.{0,6} de commerce|\bkauf(frau|mann)|\bkaufmannisch|\bkv\b`),
  P("secretaire", "Secrétaire", "Sekretärin / Sekretär", String.raw`\bsecretaire|\bsekretar`),
  P("assistant-administratif", "Assistant administratif / Assistante administrative", "Sachbearbeiterin Administration", String.raw`assistant.{0,6} administrati|assistant.{0,6} en administration|collaborat.{0,12} administrati|gestionnaire administrati|\badministrative assistant|\bsachbearbeit.{0,14} administration`),
  P("assistant-de-direction", "Assistant / Assistante de direction", "Direktionsassistentin, Executive Assistant", String.raw`assistant.{0,6} de direction|\bexecutive assistant|\bdirektionsassist|\bgeschaftsleitungsassist|assist.{0,8} geschaftsleitung|\bpersonal assistant`, { q: "assistant direction" }),
  P("ressources-humaines", "Ressources humaines (RH)", "Human Resources (HR)", String.raw`ressources humaines|\brh\b|\bhr\b|\bhuman resources|\bpersonalfach|\brecruit|\btalent acquisition`),
  P("juriste", "Juriste", "Juristin / Jurist", String.raw`\bjurist|\blegal counsel|\bavocat|\brechtsanw`),
  P("acheteur", "Acheteur / Acheteuse", "Einkäuferin / Einkäufer", String.raw`\bacheteu|\beinkauf|\bbuyer\b|\bprocurement`, { sauf: "einkaufserleb|einkaufszent" }),
  P("consultant", "Consultant / Consultante", "Consultant, Beraterin / Berater", String.raw`\bconsultant`),
  P("gerant-immobilier", "Gérant immobilier / Gérante immobilière", "Immobilienbewirtschafterin / Immobilienbewirtschafter", String.raw`gerant.{0,6} (d.immeubles|immobili|technique)|gestionnaire.{0,8} (immobili|gerance)|\bimmobilienbewirtschaft|\bbewirtschafter|\bliegenschaft`),
  // Informatique et ingénierie
  P("developpeur", "Développeur / Développeuse", "Software-Entwicklerin / Software-Entwickler", String.raw`\bdeveloppeu|\bsoftware.?(engineer|develop|entwickl)|\bentwickler|\b(web|frontend|backend|full.?stack|java|python).{0,4}(developer|entwickler|engineer)`),
  P("informaticien", "Informaticien / Informaticienne", "Informatikerin / Informatiker", String.raw`\binformaticien|\binformatiker|\bsystem.?(engineer|admin|technik)|\bict.?(fach|system|support)|administrat.{0,8} systeme|\bit.support`),
  P("data-analyst", "Data analyst et data scientist", "Data Analyst und Data Scientist", String.raw`\bdata.?(analyst|scientist|engineer)|\bdatenanalyst`, { q: "data" }),
  P("ingenieur", "Ingénieur / Ingénieure", "Ingenieurin / Ingenieur", String.raw`\bingenieu`),
  P("ingenieur-civil", "Ingénieur civil / Ingénieure civile", "Bauingenieurin / Bauingenieur", String.raw`ingenieu.{0,8} (en genie )?civil|\bbauingenieur|genie civil`),
  P("chef-de-projet", "Chef / Cheffe de projet", "Projektleiterin / Projektleiter", String.raw`\bchef.{0,5} de projet|\bprojektleit|\bproject manager|\bprojektmanag|responsable de projet`),
  // Bâtiment, technique, industrie
  P("electricien", "Électricien / Électricienne", "Elektrikerin / Elektriker, Elektroinstallateur", String.raw`\belectricien|\belektriker|\belektroinstallat|\bmontage.?elektr|\belektromonteur|\bbetriebselektr`),
  P("mecanicien", "Mécanicien / Mécanicienne", "Mechanikerin / Mechaniker", String.raw`\bmecanicien|\bmechaniker|\bautomobil.?mechatron|\bpolymechan|\bpolymecan`, { sauf: "locomotive" }),
  P("mecanicien-automobile", "Mécanicien / Mécanicienne automobile", "Automobil-Mechatronikerin, Automobilfachmann", String.raw`\bmecani.{0,12} (en |de |en maintenance d.)?(automobile|vehicule)|\bautomobil.?(mechatron|fach|mechan)`, { q: "mécanicien automobile" }),
  P("polymecanicien", "Polymécanicien / Polymécanicienne", "Polymechanikerin / Polymechaniker", "polymecan|polymechan"),
  P("automaticien", "Automaticien / Automaticienne", "Automatikerin / Automatiker", String.raw`\bautomaticien|\bautomatiker`),
  P("technicien-de-maintenance", "Technicien / Technicienne de maintenance", "Servicetechnikerin / Servicetechniker", String.raw`\btechnicien.{0,8} (de |en )?maintenance|\bservice.?techniker|\bunterhaltstech|\bbetriebstech|\binstandhalt|\bwartungstech`, { q: "technicien maintenance" }),
  P("operateur-de-production", "Opérateur / Opératrice de production", "Produktionsmitarbeiterin / Produktionsmitarbeiter", String.raw`\boperat(eur|rice).{0,10} (de |en |sur |polyvalent|cnc)|\bproduktionsmitarbeit|mitarbeit.{0,10} produktion|\banlagenfuhr|agent.{0,4} de production`, { q: "opérateur production" }),
  P("horloger", "Horloger / Horlogère", "Uhrmacherin / Uhrmacher", String.raw`\bhorloger|\bhorlogerie|\buhrmacher`),
  P("dessinateur", "Dessinateur / Dessinatrice", "Zeichnerin / Zeichner", String.raw`\bdessinat|\bzeichner`),
  P("architecte", "Architecte", "Architektin / Architekt", String.raw`\barchitecte\b|\barchitekt(in)?\b`, { sauf: "informati|solution|software|enterprise|affaires|sap|cloud|data|it.arch|system|security" }),
  P("conducteur-de-travaux", "Conducteur / Conductrice de travaux", "Bauleiterin / Bauleiter, Bauführer", String.raw`conduct.{0,8} de travaux|\bbauleit|\bbaufuhrer`, { q: "conducteur travaux" }),
  P("menuisier", "Menuisier / Menuisière", "Schreinerin / Schreiner", String.raw`\bmenuisi|\bschreiner`),
  P("macon", "Maçon / Maçonne", "Maurerin / Maurer", String.raw`\bmacon|\bmaurer`),
  P("installateur-sanitaire", "Installateur / Installatrice sanitaire", "Sanitärinstallateurin / Sanitärinstallateur", String.raw`installat.{0,6} sanitaire|\bsanitar.{0,18}(install|monteur)|\bplombier|\bheizungs(install|monteur)`, { q: "sanitaire" }),
  P("jardinier", "Jardinier / Jardinière", "Gärtnerin / Gärtner", String.raw`\bjardini|\bpaysagiste|\bgartner|\blandschaftsgart`),
  P("concierge", "Concierge et agent d'exploitation", "Hauswartin / Hauswart, Betriebsunterhalt", String.raw`\bconcierge|\bhauswart|agent.{0,6} d.exploitation|fach(frau|mann|person).{0,12} betriebsunterhalt`, { q: "concierge" }),
  P("nettoyage", "Agent / Agente de nettoyage", "Reinigungskraft, Mitarbeiter Reinigung", String.raw`\bnettoyeu|\bnettoyage|\breinigung`, { q: "nettoyage" }),
  // Logistique et transport
  P("logisticien", "Logisticien / Logisticienne", "Logistikerin / Logistiker", String.raw`\blogisticien|\blogistiker|gestionnaire.{0,8} logistique|mitarbeit.{0,10} logistik|\blogistikmitarbeit|\blagerist|\blagermitarbeit|\bmagasinier`),
  P("chauffeur", "Chauffeur / Chauffeuse", "Chauffeurin / Chauffeur, LKW-Fahrer", String.raw`\bchauffeu|\blastwagenfahr|\blkw|\bfahrer|\bbusfahr|conduct.{0,8} de bus`),
  P("conducteur-de-train", "Conducteur / Conductrice de train", "Lokführerin / Lokführer", String.raw`conduct.{0,8} de (train|locomotive)|mecanicien.{0,8} de locomotive|\blokfuhrer|\blokomotivfuhr`, { q: "locomotive" }),
  P("policier", "Policier / Policière", "Polizistin / Polizist", String.raw`\bpolici|\bpolizist|\bgendarme|aspirant.{0,14} (de )?police`),
  // Hôtellerie et restauration
  P("cuisinier", "Cuisinier / Cuisinière", "Köchin / Koch", String.raw`\bcuisini|\bkoch\b|\bkochin\b|\bcommis de cuisine|chef.{0,4} de partie|\bsous.?chef|\bcook\b`),
  P("serveur", "Serveur / Serveuse", "Servicemitarbeiterin, Kellner", String.raw`\bserveu|\bkellner|chef.{0,4} de rang|\bservicemitarbeit|\brestaurationsfach|\bwaiter|\bwaitress`),
  P("receptionniste", "Réceptionniste", "Réceptionistin, Mitarbeiter Empfang", String.raw`\breceptionn?ist|\brezeptionist|mitarbeit.{0,10} (reception|rezeption|empfang)|\bfront desk`),
  P("boulanger", "Boulanger / Boulangère, pâtissier", "Bäckerin / Bäcker, Konditor", String.raw`\bboulang|\bbacker(:|\*|/|in|-|\b)|\bpatissi|\bkonditor`),
  P("boucher", "Boucher / Bouchère", "Metzgerin / Metzger", String.raw`\bboucher|\bmetzger|\bfleischfach|\bfachverkaufer.{0,8} metzgerei`),
  // Premiers pas
  P("apprentissage", "Apprentissage", "Lehrstellen", String.raw`\bapprenti|\blehrstelle|\blernende|\blehre\b`, { contrat: "Apprentissage", nu: true }),
  P("stage", "Stage", "Praktikum", String.raw`\bstagiaire|\bstage\b|\bpraktik|\binternship|\bintern\b|\btrainee`, { contrat: "Stage", nu: true }),
  P("job-etudiant", "Job étudiant", "Studentenjobs", String.raw`etudiant|\bwerkstudent|\bstudent`, { q: "étudiant", nu: true }),
];

export const PAR_SLUG = new Map(POSTES.map(p => [p.slug, p]));

/** \b ne veut pas dire « limite de mot » dans Postgres. */
export const motifSql = (re: string) => re.replace(/\\b/g, "\\y");

/** Les métiers d'un titre d'offre, dans l'ordre de la liste. */
export function postesDuTitre(titre: string): Poste[] {
  const t = titre.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/’/g, "'");
  return POSTES.filter(p => new RegExp(p.re).test(t) && !(p.sauf && new RegExp(p.sauf).test(t)));
}
