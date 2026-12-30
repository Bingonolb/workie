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
  // Métiers précis, avant les généraux : une page d'offre ne montre que les deux premiers.
  P("gestionnaire-du-commerce-de-detail", "Gestionnaire du commerce de détail", "Detailhandelsfachfrau / Detailhandelsfachmann", String.raw`gestionnaires?.{0,12} (de |du )?commerce de detail|\bdetailhandel|(assistant|apprentissage).{0,12} (de |du |en )?commerce de detail`, { sauf: "leiter|dozent|berufsbildner", q: "commerce de détail" }),
  P("employe-de-restauration", "Employé de restauration, aide de cuisine", "Mitarbeiter Gastronomie, Küchenhilfe", String.raw`(aide|employe|collaborat|commis|auxiliaire).{0,14} (de |en |au |du )?(cuisine|restauration|restaurant)|\bkuchen(hilf|mitarb|assist|angestellt)|\bhilfsk(och|ochin)\b|mitarbeit.{0,14} (kuche|gastro|restaurant|restauration|take.?away|buffet)|\bplongeu|\bcasserolier|\bofficemitarb|\bsystemgastronom|restauration de systeme`, { sauf: "leiter|sales|account", q: "restauration" }),
  P("agent-de-securite", "Agent / Agente de sécurité", "Sicherheitsmitarbeiterin / Sicherheitsmitarbeiter", String.raw`agents?.{0,8} de (securite|surete)|\bsicherheits(mitarbeit|angestellt|dienst|agent)|\bsecurity (guard|agent)|\bsurveillant|\bladendetektiv|fach(frau|mann|person).{0,14} (sicherheit|bewachung)`, { sauf: String.raw`\bit\b|informati`, q: "agent sécurité" }),
  P("contremaitre", "Contremaître, chef / cheffe de chantier", "Polierin / Polier, Vorarbeiter", String.raw`\bpolier|\bvorarbeit|\bcontremait|\bchef.{0,4} de chantier`, { q: "contremaître" }),
  P("technicien-cvc", "Chauffage, ventilation, climatisation (CVC)", "Heizung, Lüftung, Kälte (HLK)", String.raw`\bfrigorist|\bkalte(monteu|system|techn|anlag)|\bhlks?e?\b|\bcvcs?e?\b|\bchauffagiste|\bheizungs(install|monteu|tech)|\bluftungs(anlag|monteu)|\bgebaudetechnik`, { q: "chauffage" }),
  P("electricien-de-reseau", "Électricien / Électricienne de réseau", "Netzelektrikerin / Netzelektriker", String.raw`electricien.{0,8} de reseau|\bnetzelektr|\bnetzmonteur|\bnetzfach`, { q: "électricien réseau" }),
  P("carrossier", "Carrossier / Carrossière", "Carrosseriespengler, Carrosserielackierer", String.raw`\bcarross(ier|iere)\b|\btolier|\b(c|k)arrosser?ie?(spengler|lackier)|\bautolackier|\bfahrzeuglackier`),
  P("intendance", "Femme de chambre, valet et intendance", "Hauswirtschaft und Housekeeping", String.raw`femme.{0,20} de chambre|valet de chambre|housekeep|\bhauswirtschaft|\bgouvernante|\bintendance|\blingerie|\bzimmer(madchen|frau)|\broom attendant|hotellerie.{0,3}intendance`, { sauf: "concierg|verkauf|vendeu", q: "intendance" }),
  P("planificateur-disponent", "Planificateur / Planificatrice, disponent", "Disponentin / Disponent, Planer", String.raw`\bdisponent|\bplanificat(eur|rice)|\b(supply|demand|production).?planner|\bapprovisionneu|\bproduktionsplan`, { sauf: "financier|teamleit", q: "planificateur" }),
  P("chef-de-produit", "Chef / Cheffe de produit, product manager", "Produktmanagerin / Produktmanager", String.raw`\bchef.{0,6} de produit|\bproduct.?(manager|owner)|\bprodukt.?manag`, { q: "product manager" }),
  P("specialiste-cybersecurite", "Spécialiste en cybersécurité", "Cyber Security, Informationssicherheit", String.raw`\bcyber.?(secur|securite|sicherheit|defen|risk|risi)|\b(it|ict|information|network|cloud|application).{0,3}security|\bsecurity (engineer|analyst|architect|operations)|\bsoc analyst|securite (informatique|de l.?information|des systemes)|\binformationssicherheit|\bit.sicherheit|\bpenetration test`, { q: "cyber" }),
  P("architecte-informatique", "Architecte informatique", "IT-Architekt, Solution Architect", String.raw`\b(solution|solutions|software|enterprise|cloud|data|it|ict|security|system|business|sap|platform|application|integration|domain|netzwerk|losungs?|losung)s?.{0,14}archite[ck]t|architecte.{0,24} (informati|solution|donnees|logiciel|affaires|ict|sap)|\bai archite[ck]t`, { sauf: "bauleiter", q: "architecte informatique" }),
  P("devops", "Ingénieur DevOps et cloud", "DevOps und Cloud Engineer", String.raw`\bdevops|\bcloud.{0,12} engineer|\bplatform engineer|\bsite reliability|ingenieu.{0,8} (cloud|devops)`, { q: "devops" }),
  P("business-analyst", "Business analyst", "Business Analyst", String.raw`\bbusiness.?(analyst|analyse)|\banalyste (metier|d.?affaires)`),
  P("compliance-officer", "Compliance officer", "Compliance Officer", String.raw`\bcompliance`, { sauf: "technician|cooling|engineer", q: "compliance" }),
  P("responsable-qualite", "Qualité : responsable, technicien, ingénieur", "Qualitätsmanagement und Qualitätssicherung", String.raw`\b(responsable|manager|technicien|specialiste|ingenieu|controleu|auditeur|assistant).{0,14} qualite|\bqualiticien|\bquality (manager|engineer|specialist|control|assurance|lead|officer)|\bqualitats(manag|leit|pruf|fach|sicher|kontroll|spez|verant)`, { sauf: String.raw`software|informati|\bdata\b|\btest`, q: "qualité" }),
  P("fiscaliste", "Fiscaliste", "Steuerberaterin / Steuerexperte", String.raw`\bfiscaliste|(conseill|specialiste|expert|juriste).{0,18} fiscal|\bsteuer(berat|expert|spezial|kommissar|fach)|\btax (consult|advis|manager|specialist|expert|lawyer|associate|accountant|intern)|\b(corporate|indirect|international) tax`, { q: "fiscal" }),
  P("gestionnaire-de-sinistres", "Gestionnaire de sinistres", "Schadenspezialistin / Schadenspezialist", String.raw`\bsinistre|\bschaden(spez|exp|fach|manag|sach|reg|inspek)|(mitarbeit|sachbearbeit|spezialist|leiter|expert).{0,10} schaden|\bclaims (handler|specialist|manager|adjuster|expert)`, { q: "sinistres" }),
  P("chef-de-rayon", "Chef / Cheffe de rayon", "Rayonleiterin / Rayonleiter", String.raw`(chef|responsable|adjoint).{0,24} (de |du )rayon|\brayonleit|\babteilungsleit.{0,8} (blumen|fleisch|frisch|frucht|food|non.?food|verkauf|kasse|convenience|brot|molkerei|kolonial|getrank)`, { q: "rayon" }),
  P("doctorant", "Doctorant / Doctorante (PhD)", "Doktorandin / Doktorand (PhD)", String.raw`\bdoctorant|\bdoktorand|\bdoktorat|\bphd (position|student|candidate|stelle)|\bdoctoral (student|candidate|position|researcher)|\bassistant.{0,6} doctorant`, { sauf: "post.?doc", q: "phd" }),
  P("postdoc", "Postdoc", "Postdoc", String.raw`\bpost.?doc`),
  P("gestionnaire-de-dossiers", "Gestionnaire de dossiers", "Sachbearbeiterin / Sachbearbeiter", String.raw`\bsachbearbeit|gestionnaire.{0,6} (de |en )?dossiers`, { sauf: String.raw`administration|buchhalt|immobilienbewirtsch|einkauf|\bhr\b|schaden`, q: "sachbearbeiter" }),
  P("commercial", "Commercial / Commerciale, account manager", "Aussendienst, Sales und Account Manager", String.raw`\bsales (manager|representative|executive|engineer)|\baccount.?(manager|executive)|\baussendienst|\bverkaufsleit|delegue.{0,8} commercia|\battache.{0,8} commercia|technico.?commercia|\brepresentant.{0,14} (commercia|vente)|\bverkaufsingenieu`, { sauf: "servicetech|versicherung|architect", q: "account manager" }),
  P("chef-d-equipe", "Chef / Cheffe d'équipe", "Teamleiterin / Teamleiter", String.raw`\bchef.{0,6} d.?equipe|\bteam.?leit|\bteam.?lead|\bgruppenleit|\bschichtleit`, { q: "chef équipe" }),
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
  P("vendeur", "Vendeur / Vendeuse", "Verkäuferin / Verkäufer", String.raw`\bvendeu|\bverkaufer|\bfachverkaufer|\bverkaufsberat|\bverkaufsmitarbeit|conseill.{0,8} de vente|\bsales (advisor|associate|assistant)|detailhandelsfach|gestionnaire.{0,8} commerce de detail|mitarbeiter.{0,8} verkauf`, { sauf: String.raw`apprenti|lehrstelle|\blernende|schnupper|gestionnaire.{0,12} commerce de detail|detailhandels` }),
  P("caissier", "Caissier / Caissière", "Kassiererin / Kassierer", String.raw`\bcaissi|\bkassier|mitarbeit.{0,10} kasse`),
  P("gerant-de-magasin", "Gérant / Gérante de magasin", "Filialleiterin / Filialleiter", String.raw`gerant.{0,12} (de )?(magasin|filiale|succursale)|\bfilialleit|\bstore manager|\bmarktleit|responsable de magasin`, { sauf: "personalberat|branch manager|feststellen", q: "gérant magasin" }),
  P("conseiller-clientele", "Conseiller / Conseillère clientèle", "Kundenberaterin / Kundenberater", String.raw`conseill.{0,10} (a la |a )?client|\bkundenberat|\bkundenbetreu|\bclient advisor|\brelationship manager`, { q: "conseiller client" }),
  P("conseiller-en-assurance", "Conseiller / Conseillère en assurance", "Versicherungsberaterin / Versicherungsberater", String.raw`conseill.{0,14} (en )?(assurance|prevoyance)|\bversicherungsberat|\bversicherungs.{0,6}vorsorge`, { q: "conseiller assurance" }),
  P("service-client", "Service client et call center", "Kundendienst und Contact Center", String.raw`call.?cent|contact cent|\bcustomer (service|care)|\bkundendienst|service client`, { sauf: "horlog|verkauf|vendeu|kasse|caisse|blumen", q: "service client" }),
  // Bureau, finance, droit
  P("comptable", "Comptable", "Buchhalterin / Buchhalter", String.raw`\bcomptable|\bcomptabilite|buchhalter(in)?\b|\bbuchhaltung|\baccountant|\bfinanzbuchhalt`, { sauf: "assesseu" }),
  P("controleur-de-gestion", "Contrôleur / Contrôleuse de gestion", "Controllerin / Controller", String.raw`controleu.{0,12} de gestion|\bcontroller`),
  P("auditeur", "Auditeur / Auditrice", "Wirtschaftsprüferin / Auditor", String.raw`\baudit(eur|rice)|\bauditor|wirtschaftspruf|\baudit (senior|manager|associate|assistant)`),
  P("employe-de-commerce", "Employé / Employée de commerce", "Kauffrau / Kaufmann (KV)", String.raw`\bemploye.{0,6} de commerce|\bkauf(frau|mann)|\bkaufmannisch|\bkv\b`),
  P("secretaire", "Secrétaire", "Sekretärin / Sekretär", String.raw`\bsecretaire|\bsekretar`),
  P("assistant-administratif", "Assistant administratif / Assistante administrative", "Sachbearbeiterin Administration", String.raw`assistant.{0,6} administrati|assistant.{0,6} en administration|collaborat.{0,12} administrati|gestionnaire administrati|\badministrative assistant|\bsachbearbeit.{0,14} administration`),
  P("assistant-de-direction", "Assistant / Assistante de direction", "Direktionsassistentin, Executive Assistant", String.raw`assistant.{0,6} de direction|\bexecutive assistant|\bdirektionsassist|\bgeschaftsleitungsassist|assist.{0,8} geschaftsleitung|\bpersonal assistant`, { q: "assistant direction" }),
  P("ressources-humaines", "Ressources humaines (RH)", "Human Resources (HR)", String.raw`ressources humaines|\brh\b|\bhr\b|\bhuman resources|\bpersonalfach|\brecruit|\btalent acquisition`),
  P("juriste", "Juriste", "Juristin / Jurist", String.raw`\bjurist|\blegal counsel|\bavocat|\brechtsanw|\blawyer|\banwalt|\blegal officer|\bparalegal|\bstaatsanw|\bgreffi`),
  P("acheteur", "Acheteur / Acheteuse", "Einkäuferin / Einkäufer", String.raw`\bacheteu|\beinkauf|\bbuyer\b|\bprocurement`, { sauf: "einkaufserleb|einkaufszent" }),
  P("consultant", "Consultant / Consultante", "Consultant, Beraterin / Berater", String.raw`\bconsultant`),
  P("gerant-immobilier", "Gérant immobilier / Gérante immobilière", "Immobilienbewirtschafterin / Immobilienbewirtschafter", String.raw`gerant.{0,6} (d.immeubles|immobili|technique)|gestionnaire.{0,8} (immobili|gerance)|\bimmobilienbewirtschaft|\bbewirtschafter|\bliegenschaft`),
  // Informatique et ingénierie
  P("developpeur", "Développeur / Développeuse", "Software-Entwicklerin / Software-Entwickler", String.raw`\bdeveloppeu|\bsoftware.?(engineer|develop|entwickl)|\bentwickler|\b(web|frontend|backend|full.?stack|java|python).{0,4}(developer|entwickler|engineer)`),
  P("informaticien", "Informaticien / Informaticienne", "Informatikerin / Informatiker", String.raw`\binformaticien|\binformatiker|\bsystem.?(engineer|admin|technik)|\bict.?(fach|system|support)|administrat.{0,8} systeme|\bit.support`, { sauf: "elektro" }),
  P("data-analyst", "Data analyst et data scientist", "Data Analyst und Data Scientist", String.raw`\bdata.?(analyst|scientist|engineer)|\bdatenanalyst`, { q: "data" }),
  P("ingenieur", "Ingénieur / Ingénieure", "Ingenieurin / Ingenieur", String.raw`\bingenieu|[a-z]ingenieur(in)?\b`, { sauf: String.raw`\bingenieur(bau|geolog|holz)|zeichner|\bpolier` }),
  P("ingenieur-civil", "Ingénieur civil / Ingénieure civile", "Bauingenieurin / Bauingenieur", String.raw`ingenieu.{0,8} (en genie )?civil|\bbauingenieur|genie civil`, { sauf: "dessinat" }),
  P("chef-de-projet", "Chef / Cheffe de projet", "Projektleiterin / Projektleiter", String.raw`\bchef.{0,5} de projet|\bprojektleit|\bproject manager|\bprojektmanag|responsable de projet`),
  // Bâtiment, technique, industrie
  P("electricien", "Électricien / Électricienne", "Elektrikerin / Elektriker, Elektroinstallateur", String.raw`\belectricien|\belektriker|\belektroinstallat|\bmontage.?elektr|\belektromonteur|\bbetriebselektr`),
  P("mecanicien", "Mécanicien / Mécanicienne", "Mechanikerin / Mechaniker", String.raw`\bmecanicien|mechaniker(in)?\b|\bautomobil.?mechatron|\bpolymechan|\bpolymecan`, { sauf: "locomotive" }),
  P("mecanicien-automobile", "Mécanicien / Mécanicienne automobile", "Automobil-Mechatronikerin, Automobilfachmann", String.raw`\bmecani.{0,12} (en |de |en maintenance d.)?(automobile|vehicule)|\bautomobil.?(mechatron|fach|mechan)`, { q: "mécanicien automobile" }),
  P("polymecanicien", "Polymécanicien / Polymécanicienne", "Polymechanikerin / Polymechaniker", "polymecan|polymechan"),
  P("automaticien", "Automaticien / Automaticienne", "Automatikerin / Automatiker", String.raw`\bautomaticien|\bautomatiker`),
  P("technicien-de-maintenance", "Technicien / Technicienne de maintenance", "Servicetechnikerin / Servicetechniker", String.raw`\btechnicien.{0,8} (de |en )?maintenance|\bservice.?techniker|\bunterhaltstech|\bbetriebstech|\binstandhalt|\bwartungstech`, { q: "technicien maintenance" }),
  P("operateur-de-production", "Opérateur / Opératrice de production", "Produktionsmitarbeiterin / Produktionsmitarbeiter", String.raw`\boperat(eur|rice).{0,10} (de |en |sur |polyvalent|cnc)|\bproduktionsmitarbeit|mitarbeit.{0,10} produktion|\banlagenfuhr|agent.{0,4} de production`, { q: "opérateur production" }),
  P("horloger", "Horloger / Horlogère", "Uhrmacherin / Uhrmacher", String.raw`\bhorloger|\bhorlogerie|\buhrmacher`),
  P("dessinateur", "Dessinateur / Dessinatrice", "Zeichnerin / Zeichner", String.raw`\bdessinat|\bzeichner`),
  P("architecte", "Architecte", "Architektin / Architekt", String.raw`\barchitecte\b|\barchitekt(in)?\b`, { sauf: "informati|solution|software|enterprise|affaires|sap|cloud|data|it.arch|system|security|donnees|netzwerk|\\bai\\b|\\bict\\b|domaine" }),
  P("conducteur-de-travaux", "Conducteur / Conductrice de travaux", "Bauleiterin / Bauleiter, Bauführer", String.raw`(conduct|direct).{0,10} de travaux|\bbauleit|(ober|fach|chef|projekt|gesamt)bauleit|\bbaufuhrer`, { q: "conducteur travaux" }),
  P("menuisier", "Menuisier / Menuisière", "Schreinerin / Schreiner", String.raw`\bmenuisi|\bschreiner`),
  P("macon", "Maçon / Maçonne", "Maurerin / Maurer", String.raw`\bmacon|\bmaurer`),
  P("installateur-sanitaire", "Installateur / Installatrice sanitaire", "Sanitärinstallateurin / Sanitärinstallateur", String.raw`installat.{0,6} sanitaire|\bsanitar.{0,18}(install|monteur)|\bplombier|\bheizungs(install|monteur)`, { q: "sanitaire" }),
  P("jardinier", "Jardinier / Jardinière", "Gärtnerin / Gärtner", String.raw`\bjardini|\bpaysagiste|\bgartner|\blandschaftsgart`),
  P("concierge", "Concierge et agent d'exploitation", "Hauswartin / Hauswart, Betriebsunterhalt", String.raw`\bconcierge|\bhauswart|agent.{0,6} d.exploitation|fach(frau|mann|person).{0,12} betriebsunterhalt`, { q: "concierge" }),
  P("nettoyage", "Agent / Agente de nettoyage", "Reinigungskraft, Mitarbeiter Reinigung", String.raw`\bnettoyeu|\bnettoyage|\breinigung|reiniger(in)?\b|\braumpfleg|(spezial|industrie|unterhalts|stadt)reinigung`, { q: "nettoyage" }),
  // Logistique et transport
  P("logisticien", "Logisticien / Logisticienne", "Logistikerin / Logistiker", String.raw`\blogisticien|\blogistiker|gestionnaire.{0,8} logistique|mitarbeit.{0,10} logistik|\blogistikmitarbeit|\blagerist|\blagermitarbeit|\bmagasinier|\bmagaziner|\bemploye.{0,6} logistique|mitarbeit.{0,10} lager|\bcariste|\bstaplerfahr`),
  P("chauffeur", "Chauffeur / Chauffeuse", "Chauffeurin / Chauffeur, LKW-Fahrer", String.raw`\bchauffeu|chauffeur(in)?\b|\blastwagenfahr|\blkw.?(fahr|chauff)|\bfahrer|\bbusfahr|conduct.{0,8} de (bus|vehicules)`),
  P("conducteur-de-train", "Conducteur / Conductrice de train", "Lokführerin / Lokführer", String.raw`conduct.{0,8} de (train|locomotive)|mecanicien.{0,8} de locomotive|\blokfuhrer|\blokomotivfuhr`, { q: "locomotive" }),
  P("policier", "Policier / Policière", "Polizistin / Polizist", String.raw`\bpolici(er|ere)|\bpolizist|\bgendarme|aspirant.{0,14} (de )?police`),
  // Hôtellerie et restauration
  P("cuisinier", "Cuisinier / Cuisinière", "Köchin / Koch", String.raw`\bcuisini|\bkoch\b|\bkochin\b|\bcommis de cuisine|chef.{0,4} de partie|\bsous.?chef|\bcook\b`),
  P("serveur", "Serveur / Serveuse", "Servicemitarbeiterin, Kellner", String.raw`\bserveu|\bkellner|chef.{0,4} de rang|\bservicemitarbeit|\brestaurationsfach|\bwaiter|\bwaitress`),
  P("receptionniste", "Réceptionniste", "Réceptionistin, Mitarbeiter Empfang", String.raw`\breceptionn?ist|\brezeptionist|mitarbeit.{0,10} (reception|rezeption|empfang)|\bfront desk|\bfront.?office (agent|supervis)|\bguest relation`),
  P("boulanger", "Boulanger / Boulangère, pâtissier", "Bäckerin / Bäcker, Konditor", String.raw`\bboulang(er|ere)s?\b|\bbacker(:|\*|/|in|-|\b)|\bpatissi(er|ere)s?\b|\bkonditor`),
  P("boucher", "Boucher / Bouchère", "Metzgerin / Metzger", String.raw`\bboucher(e|s|es)?\b|\bmetzger(in)?\b|\bfleischfach`),
  // Premiers pas
  P("apprentissage", "Apprentissage", "Lehrstellen", String.raw`\bapprenti|\blehrstelle|\blernende|\blehre\b`, { contrat: "Apprentissage", nu: true }),
  P("stage", "Stage", "Praktikum", String.raw`\bstagiaire|\bstage\b|\bpraktik|\binternship|\bintern\b|\btrainee`, { contrat: "Stage", nu: true }),
  P("job-etudiant", "Job étudiant", "Studentenjobs", String.raw`etudiant|\bwerkstudent|\bstudent`, { sauf: String.raw`\bph.?d\b|doctora|studentship|summer student`, q: "étudiant", nu: true }),
  P("premier-emploi", "Débutant et premier emploi", "Berufseinstieg und Quereinstieg", String.raw`\bjunior|\bgraduate\b|jeunes? diplome|\b(hochschul)?absolvent|\bberufseinst|\bquereinst|\bdebutant|sans experience|premier emploi|\bentry.?level|\btrainee`, { sauf: String.raw`\bsenior`, q: "junior", nu: true }),
  P("job-d-appoint", "Auxiliaire et job d'appoint", "Aushilfe und Nebenjob", String.raw`\bauxiliaire|\baushilf|sur appel|\bauf abruf|\bstundenlohn|\bnebenjob`, { sauf: "auxiliaire de sante|auxiliaire de vie", q: "auxiliaire", nu: true }),
  P("travail-saisonnier", "Travail saisonnier", "Saisonstellen", String.raw`\bsaison`, { q: "saison", nu: true }),
];

export const PAR_SLUG = new Map(POSTES.map(p => [p.slug, p]));

/** \b ne veut pas dire « limite de mot » dans Postgres. */
export const motifSql = (re: string) => re.replace(/\\b/g, "\\y");

/** [titre normalisé, contrat, canton, employeur, nombre d'offres] */
export type GroupeOffres = [string | null, string | null, string | null, string, number];
export type CompteDePoste = { poste: string; canton: string | null; n: number; employeurs: number; premiers: [string, number][] };
/** Combien d'employeurs une page de métier nomme sous « Qui recrute ». */
const PREMIERS = 12;

/**
 * Combien d'offres et d'employeurs par métier, en Suisse et par canton (au
 * moins dix offres). Compté ici et non dans la base : comparer 90 motifs à
 * 13 000 titres l'occupait des secondes, à chaque page préparée pendant une
 * mise en ligne, qui a fini par échouer (2026-12-24).
 */
export function compterPostes(groupes: GroupeOffres[], min = 10): CompteDePoste[] {
  const sortie: CompteDePoste[] = [];
  for (const p of POSTES) {
    const re = new RegExp(p.re), sauf = p.sauf ? new RegExp(p.sauf) : null;
    const zones = new Map<string | null, { n: number; qui: Map<string, number> }>();
    const ajouter = (zone: string | null, n: number, qui: string) => {
      const z = zones.get(zone) ?? { n: 0, qui: new Map<string, number>() };
      z.n += n; z.qui.set(qui, (z.qui.get(qui) ?? 0) + n); zones.set(zone, z);
    };
    for (const [titre, contrat, canton, employeur, n] of groupes) {
      if (p.contrat ? contrat !== p.contrat : !titre || !re.test(titre) || (sauf && sauf.test(titre))) continue;
      ajouter(null, n, employeur);
      if (canton) ajouter(canton, n, employeur);
    }
    for (const [canton, z] of zones) if (z.n >= min) sortie.push({ poste: p.slug, canton, n: z.n, employeurs: z.qui.size, premiers: [...z.qui].sort((a, b) => b[1] - a[1]).slice(0, PREMIERS) });
  }
  return sortie;
}

/** Les métiers d'un titre d'offre, dans l'ordre de la liste. */
export function postesDuTitre(titre: string): Poste[] {
  const t = titre.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/’/g, "'");
  return POSTES.filter(p => new RegExp(p.re).test(t) && !(p.sauf && new RegExp(p.sauf).test(t)));
}

/**
 * Ce qu'on tape pour chercher ce métier. « Chef / Cheffe de projet » donne
 * « Chef de projet », jamais « Chef » seul, qui ramenait tous les chefs. En
 * allemand, la forme courte (« Verkäufer ») retrouve aussi « Verkäuferin ».
 */
export function motRecherche(p: { fr: string; de: string; q?: string }, langue: "fr" | "de" = "fr"): string {
  if (langue === "fr" && p.q) return p.q;
  const nom = p[langue].split(",")[0].replace(/\s*\(.*\)/, "").trim();
  const [gauche, droite] = nom.split(" / ");
  if (!droite) return nom;
  return langue === "de" ? droite : [gauche, ...droite.split(" ").slice(gauche.split(" ").length)].join(" ");
}
