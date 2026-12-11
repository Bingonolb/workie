// Métier d'une offre : la famille de postes, pas le secteur de l'entreprise.
//
// Le secteur dit ce que fait l'employeur ; le métier dit ce que fera la
// personne. Un comptable chez La Poste est en « Finance », un chauffeur chez
// UBS en « Logistique & transport ». C'est ainsi que cherchent les gens, et
// ainsi que classent les grands sites d'emploi (domaines professionnels de
// jobs.ch, fonctions de LinkedIn).
//
// Douze familles, pas plus : assez pour que chacun s'y retrouve, assez peu
// pour tenir sur une rangée. Le classement se fait à la synchronisation, sur
// le titre d'abord (il dit le poste), puis sur le début du texte quand le titre
// ne suffit pas. Français, allemand, italien et anglais. Ce qui ne se laisse
// pas classer reste « autres » : mieux vaut ne rien dire que se tromper.

/** Codes stockés (colonne job_offers.metier), dans l'ordre d'affichage par défaut. */
export const METIERS = [
  "logistique", "vente", "informatique", "finance", "administration", "marketing",
  "technique", "construction", "sante", "hotellerie", "enseignement", "droit", "securite", "autres",
];

// Mots écrits sans accents ni majuscules : le texte est normalisé avant.
// Deux sortes de motifs par famille :
//  - `mots` : début de mot (« it » ne doit pas se lire dans « audit ») ;
//  - `racines` : n'importe où, pour les mots composés allemands
//    (« Fachverkäufer », « Systemgastronomie », « Lastwagenchauffeur »).
// L'ordre compte pour le titre : la première famille reconnue l'emporte, de la
// plus précise à la plus générale (« Juriste en droit bancaire » est du droit,
// pas de la finance ; « Business Engineer » de l'informatique).
const FAMILLES = [
  ["droit", "juriste|law\\b|jurist|avocat|anwalt|legal counsel|legal (assistant|specialist|officer)|paralegal|notaire|notar|compliance|greffier|substitut|magistrat", "rechtsanwalt|gerichtsschreiber"],
  ["securite", "sicherheit\b|police|polizei|policier|polizist|agent(e)? de securite|security officer|securitas|sicherheitsassist|sicherheitsdienst|surveillan|garde.frontiere|grenzwach|gendarm|militaire|soldat|feuerwehr|pompier|fahndung", "sicherheitsmitarbeit|botschaftsschutz"],
  ["sante", "infirmi|infermier|fage\\b|ase\\b|aide.soignant|soins|medecin|arzt|arztin|medico|pharmaci|apothek|drogist|physiotherap|ergotherap|therapeut|psycholog|psychiat|sage.femme|hebamme|assistant(e)? medical|mpa\\b|praxisassist|radiolog|dental|dentaire|zahn|educat(eur|rice) (social|de la petite)|sozialpadagog|sozialarbeit|travailleu(r|se) social|betreu|accompagnant|aide a domicile|spitex|ambulan|rettungssanit|operatore socio|clinique|klinik|patient|geriatr|optometr|opticien|augenoptik|podolog|dieteti|ernahrungsberat|hopital|spital|ehpad|ems\\b", "pflege|medizin|therapie|notfall|eingliederung|klinisch|neurolog|versorgungsassist|socio.educati|praparator|pharma.?assist|praxiskoordinat|medical\\b|tarifmanagement medical"],
  ["hotellerie", "cuisini|koch\\b|kochin|cuoco|chef de (partie|cuisine|rang)|sous.chef|commis|serveu|servicemitarbeit|servicefach|kellner|cameriere|barista|barkeeper|barman|sommeli|housekeeping|nettoyage|reinigung|pulizi|cleaning|gouvernant|femme de chambre|hotel|restaura|boulang|backer|baecker|patissi|konditor|plongeu|casserolier|receptionniste|front office agent|f&b|food & beverage|cafeteria|cafe\\b|traiteur|boucher|metzger|fromag|kase\\b|kuche|kuchen|bar manager|bar\\b|hospitality|crew ?member|bedienung|gastraum|catering|personalrestaurant|frische", "gastro|backerei|patiss|kuchenchef|kuchenangestell|zimmermadchen|lebensmitteltechnolog|fleischfach|backwaren|bacher"],
  ["enseignement", "enseignant|lehrer|lehrperson|lehrkraft|professeu?r|dozent|docente|formateu?r|ausbildner|chercheu?r|researcher|research (assistant|associate|scientist|ascensor|ascenseur|aufzug|montator|konfektionier|she\\b|fellow)|fellowship|postdoc|doctorant|doktorand|phd|wissenschaftlich|assistant(e)? de recherche|bibliothec|bibliothek|master.?s thesis|kindergarten|heilpadagog|fachdidakt|logopedi|educat(eur|rice)|maitre|maitresse|schulleit|professorship|professur|studienkoordinat", "lehrperson|unterricht|professur"],
  ["informatique", "developpeu|developer|entwickler|sviluppatore|software|informati|it\\b|ict\\b|data\\b|daten|cloud|devops|cyber|security (engineer|analyst|consultant|architect|specialist)|sap\\b|scrum|product owner|ux\\b|ui\\b|frontend|front.end|backend|back.end|full.?stack|network|reseau|system(e)? ?(engineer|administrat|techni|ingenieur|spezialist)|applikation|application (engineer|manager|specialist)|business (engineer|analyst)|analytics|machine learning|intelligence artificielle|ai\\b|ki\\b|programm|solution architect|service desk|helpdesk|support (informatique|it)|web\\b|java|python|dotnet|salesforce|erp\\b|crm\\b|digital workplace|edi\\b", "informatik|software|datenbank|applikation"],
  ["finance", "comptab|buchhalt|contabil|accountant|accounting|financ|finanz|controll|audit|revis(eur|or)|treasur|tresor|fiscal|steuer|tax\\b|credit|kredit|portefeuille|portfolio|actuair|aktuar|treuhand|fiduciair|payroll|salaires|asset|wealth|banking|banquier|private bank|investment|investiss|risk|risque|debitor|kreditor|vermogensverwalt|m&a|merger|corporate finance|versicher|assuranc|assicura|prevoyance|vorsorge|sinistre|schaden|underwrit|uvg\\b|lpp\\b|bvg\\b|hypothe|anlageberat|relationship manager|kundenberater bank|firmenkunden|forderung|bankeinstieg|privatkunden", "buchhalt|finanz|versicherung|vorsorge|treuhand|lohnbuch|steuer"],
  ["marketing", "marketing|communica|kommunikation|redakt|redact|journalist|content|social media|community manager|graphis|grafik|design(er|erin)?\\b|brand|public relations|medien|media|evenement|event|webdesign|copywrit|advertising|publicit|werbung|traduct|ubersetz|translator|interpret|dolmetsch|fotograf|photograph|video|merchandis", "marketing|kommunikation|werbe"],
  ["administration", "rh\\b|hr\\b|human resources|ressources humaines|personalfach|personalassist|personalberat|personalleit|recrut|recruit|talent acqui|sachbearbeit|kaufmann|kauffrau|kaufm|employe.{0,4}de commerce|impiegat|secretai|sekretar|assistant(e)? (de direction|administrati|executive|personnel)|executive assistant|administrat|reception|empfang|office manager|backoffice|back.office|team assistant|verwaltung|gestionnaire|sachbearbeitung|workforce|kanzlei|immobilien|immobilier|bewirtschaft|gerance|regie\\b|learning & development|project coordinator|coordinat(eur|rice)|koordinat|assistenz", "sachbearbeit|kaufmann|kauffrau|direktionsassist|teamassist|verwaltung|personaladmin"],
  ["logistique", "chauffeu|fahrer|lenker|autista|camion|lkw|logisti|lager|magasin(ier)?|magazin|entrepot|disponent|disposit|zustell|zeitung|livreu|kurier|coursier|transport|spedit|spediz|zoll|douan|dogan|supply chain|einkauf\\b|einkaufer|einkaufs(leit|spezial|sachbearb|assist)|achat|acheteu|procurement|purchasing|parkdienst|cariste|stapler|umschlag|sortier|tri des|paket|colis|postier|facteur|distribution|warehouse|fleet|flotte|demenag|umzug|kommission|auslief|lokfuhr|conducteur (de train|de bus|poids)|buschauff|tram", "chauffeur|fahrer|logistik|lager|transport|zustell|kommissionier|spedition"],
  ["construction", "macon|maurer|charpent|zimmermann|menuisi|schreiner|ebenist|peintre|maler\\b|platri|gipser|carrel|plattenleg|bauleit|chef de chantier|conducteur de travaux|polier|architect|archite|dessinat|zeichner|geometre|geomat|sanitair|sanitar|heizung|chauffag|ferblant|spengler|couvreu|dachdeck|paysagist|gartner|jardinier|forestier|forstwart|strassenbau|tiefbau|hochbau|genie civil|construction|baustelle|chantier|installateur|elektroinstall|voie ferree|gleisbau|ferroviaire|bahntechn|hvac|cvc|cvse|bauprojektleit|ausfuhrungsprojektleit|bauphysik|untertagbau", "bauleit|bauingenieur|baumaschin|maurer|zimmerei|gleisbau|strassenbau|gebaudetechn|haustechn"],
  ["technique", "ingenieu|ingenieur|engineer|ingegnere|techni(cien|ker|co|cal|que)|mecani|mechani|meccanic|polymecan|polymechan|mechatronik|elektr|electr|elettric|automati|automobil|maintenance|unterhalt|instandhalt|monteur|montage|produktion|production|produzione|fertigung|operateu|operator|qualite|quality|qualitat|r&d|recherche et developpement|chimist|chemi|laborant|labor|laboratoire|horlog|uhrmach|micromecan|cnc|machiniste|schlosser|serruri|soudeu|schweiss|konstrukteur|projektleiter|chef(fe)? de projet|project manager|projektmanag|anlagenfuhr|betriebsmitarbeit|hauswart|concierge|facility|operations|packaging|geolog|hydrogeolog|environnement|umwelt|energie|physi(k|que|cist)|biolog|scientist|carross|giesser|schichtfuhr|betriebs?spezial|arbeitssicherheit|sante et securite au travail|hse\\b|exploitation des batiments", "mechanik|mechaniker|techniker|technolog|elektronik|elektrik|fertigung|unterhalt|ingenieur|laborant|monteur"],
  ["vente", "vend(eur|euse)|verkauf|venditr|vendit|sales|vertrieb|account (manager|executive)|key account|kundenberat|kundendienst|kundenservice|conseill|consulente|service client|customer|client|caissi|kassier|filial|gerant|store|shop|boutique|commerce de detail|detailhandel|commercial|developpement commercial|business develop|aussendienst|innendienst|call ?center|contact center|agent(e)? de voyage|ladenleit|rayonleit|modeberat|stilberat|retail|e.commerce|telesales|vente|ventes|kundendialog|floor manager|supermarkt|fruchte|gemuse|fleisch und fisch|food|kasse|volg|florist|car wash|franchise", "verkauf|verkaufer|detailhandel|filialleit|kundenberat|kundendienst|ladenleit|rayonleit"],
];

const MOTIFS = FAMILLES.map(([code, mots, racines]) => [code, new RegExp(`\\b(?:${mots})|${racines ? `(?:${racines})` : "(?!)"}`)]);

const normaliser = s => (s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/<[^>]+>/g, " ").replace(/(\p{L})[·∙•*:](?=\p{L})/gu, "$1");

/**
 * Métier d'une offre, d'après son titre puis le début de son texte.
 * @param {string} titre
 * @param {string | null | undefined} texte
 * @returns {string} un code de METIERS
 */
export function metierOffre(titre, texte) {
  const t = normaliser(titre);
  for (const [code, motif] of MOTIFS) if (motif.test(t)) return code;
  // Titre muet (« Springer:in », « Mitarbeiter:in 80-100 % ») : le début du
  // texte, qui décrit les tâches. Il faut deux familles d'écart pour trancher :
  // un mot isolé ne suffit pas.
  const corps = normaliser(texte).slice(0, 1500);
  if (!corps) return "autres";
  const scores = MOTIFS.map(([code, motif]) => [code, (corps.match(new RegExp(motif.source, "g")) ?? []).length]);
  scores.sort((a, b) => b[1] - a[1]);
  const [premier, second] = scores;
  return premier[1] >= 2 && premier[1] > second[1] ? premier[0] : "autres";
}
