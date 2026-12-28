// Canton d'une offre, à partir de son lieu (« Zurich », « Bern-Brünnen »,
// « Restaurant St.Gallen Shopping Arena », « Lugano, TI »).
//
// Les flux des employeurs donnent une ville, jamais le canton. Les localités
// ci-dessous couvrent les lieux réellement publiés ; ce qui ne se reconnaît
// pas (« Télétravail », « Suisse romande », une ville étrangère) reste sans
// canton : l'offre figure sous « Tous les cantons », jamais sous un faux.
//
// Quelques noms existent dans plusieurs cantons (Buchs, Reinach, Muri…) :
// le canton de l'entreprise départage, sinon le premier cité, le plus peuplé.

// Clés écrites comme `normaliser` les rend : minuscules, sans accents, « st »
// pour Saint/Sankt/St., espaces à la place de la ponctuation.
const PAR_CANTON = {
  ZH: "rikon|rikon im tosstal|zurich|zuerich|zuricher|ganzer kanton zurich|winterthur|winterthour|winthertur|dubendorf|glattpark|glattzentrum|dietikon|schlieren|wallisellen|kloten|mannedorf|wadenswil|uster|adliswil|rumlang|hinwil|volketswil|volkiland|horgen|wetzikon|regensdorf|stafa|affoltern am albis|affoltern a a|meilen|feldmeilen|dietlikon|thalwil|kemptthal|kusnacht|wettswil|wettswil am albis|nanikon|nanikon greifensee|greifensee|bulach|bachenbulach|dallikon|danikon|birmensdorf|seuzach|dielsdorf|urdorf|embrach|oberembrach|neftenbach|oberglatt|feuerthalen|ruschlikon|kleinandelfingen|andelfingen|zumikon|elgg|huntwangen|lindau|brutten|weiach|langnau am albis|oerlikon|witikon|wiedikon|fehraltorf|fehraltdorf|pfungen|hombrechtikon|wangen bruttisellen|bruttisellen|illnau effretikon|effretikon|richterswil|maur|monchaltorf|hittnau|lufingen|bassersdorf|hinteregg|kollbrunn|oberengstringen|wiesendangen|rorbas|samstagern|opfikon|glattbrugg|eglisau|forch|zollikon|zollikerberg|stammheim|hettlingen|raterschen|turbenthal|benglen|uitikon|weiningen|obfelden|tagelswangen|kappel am albis|oetwil am see|oberrieden|otelfingen|fahrweid|marthalen|mettmenstetten|gutenswil|balgrist|baretswil|hagenbuch|russikon|neerach|niederweningen|reckenholz|hochfelden|bauma|elsau|herrliberg|bonstetten|neumunsterallee|brunaupark|flughafen zrh|schwerzenbach|volken|sihlbrugg|nanikon|uetikon am see|uetikon|grafstal|guntalingen|geroldswil|unterstammheim",
  BE: "niederonz|neuenegg|tramelan|berne|bern|berner|stadt bern|biel|bienne|thoune|thun|gwatt|zollikofen|burgdorf|berthoud|ostermundigen|langenthal|ittigen|worblaufen|interlaken|unterseen|herzogenbuchsee|gstaad|saanen|konolfingen|spiez|urtenen|urtenen schonbuhl|schonbuhl|heimberg|moutier|gumligen|st imier|langnau im emmental|langnau i e|langnau ilfis|jegenstorf|wabern|koniz|liebefeld|niederwangen|niederscherli|uetendorf|lyssach|munsingen|kallnach|lyss|aarberg|worb|munchenbuchsee|grindelwald|schwarzenburg|wangen an der aare|laupen|moosseedorf|oberbipp|niederbipp|safnern|krauchthal|belp|macolin|magglingen|oberburg|aegerten|wilderswil|pieterlen|oberhofen am thunersee|trubschachen|meikirch|nidau|zweisimmen|studen|brienz|meiringen|oberhasli|zimmerwald|uettligen|steffisburg|oey|lauterbrunnen|murren|tavannes|kandersteg|kandergrund|huttwil|zaziwil|grosshochstetten|kehrsatz|koppigen|wynigen|schangnau|hindelbank|eriswil|courtelary|kirchlindach|allmendingen|madiswil|ins|muntschemier|sumiswald|gunten|leissigen|rubigen|krattigen|fraubrunnen|heimiswil|ipsach|schwadernau|butzberg|kappelen|buren an der aare|lenk|wichtrach|zollbruck|valbirse|reconvilier|pery la heutte|batterkinden|erlach|sigriswil|tauffelen|walperswil|aefligen|reichenbach im kandertal|bonigen|morigen|aarwangen|blumenstein|kaufdorf|ruschegg|ruschegg heubach|dotzigen|biglen|ortschwaben|preles|mulenen|stettlen|reutigen|hasle ruegsau|buetigen|holligen|frutigen|adelboden|jens|krailigen|arch|emmental|seeland|jungfrau|engeried|muristalden|ryfflihof|spiegel|uetendorf|laupen|rohrbach|reichenbach|heiligenschwendi|riggisberg|gampelen|hunibach|villeret",
  LU: "lucerne|luzern|luzerner|emmen|emmenbrucke|sursee|ebikon|rothenburg|dierikon|kriens|kirens|nottwil|altishofen|wolhusen|hochdorf|horw|willisau|dagmersellen|triengen|gisikon|root|oberkirch|sempach|buchrain|perlen|buttisholz|escholzmatt|escholzmatt marbach|kastanienbaum|reiden|malters|ettiswil|schenkon|schotz|nebikon|knutwil|romerswil|baldegg|beromunster|adligenswil|meggen|ballwil|staffelbach|menznau|meierskappel|udligenswil|ruswil|neuenkirch|entlebuch|vitznau|weggis|egolzwil|schupfheim|sorenberg|pfaffnau|grosswangen|kaltbach|tribschen|hitzkirch|rosslimatt|schachen|eich|neudorf|st erhard|inwil|littau|schlierbach",
  UR: "uri|andermatt|schattdorf|fluelen|erstfeld|wassen|seelisberg",
  SZ: "kussnacht|kussnacht am rigi|kussnacht a r|siebnen|brunnen|schwyz|altendorf|lachen|freienbach|ibach|ibach schwyz|einsiedeln|reichenburg|wollerau|schindellegi|gersau|tuggen|muotathal|schubelbach|steinen|oberiberg|goldau|ingenbohl|merlischachen|vorderthal|seewen markt|seewen seewenmarkt|seewen schwyz|immensee",
  OW: "sarnen|sachseln|alpnach|kerns|engelberg|giswil",
  NW: "stans|obburgen|stansstad|buochs|beckenried|wolfenschiessen|ennetburgen|emmetten|dallenwil|kehrsiten",
  GL: "glarus|glaris|niederurnen|netstal|bilten|elm|ennenda|ziegelbrucke|schwanden|braunwald|mitlodi|linthal",
  ZG: "zug|zoug|baar|steinhausen|cham|rotkreuz|risch|risch rotkreuz|hunenberg|unterageri|oberageri|menzingen|buonas|neuheim|walchwil",
  FR: "fribourg|freiburg|deutschfreiburg|villars sur glane|bulle|estavayer|estavayer le lac|murten|morat|meyriez|givisiez|granges paccot|romont|matran|avry|avry sur matran|courtepin|tafers|marsens|mont vully|riaz|grolley|dudingen|dudigen|guin|kerzers|chatel st denis|chatel saint denis|val de charmey|charmey|ursy|posieux|rossens|gibloux|broc|schmitten|plaffeien|st ursen|sevaz|marly|la tour de treme|giffers|belfaux|grandvillard|cheyres|cheyres chables|chenens|domdidier|gumefens|vuadens|sales|courgevaux|drognens|epagny|sense|gruyere|la gruyere|hauterive fr|belmont broye",
  SO: "soleure|solothurn|zuchwil|oensingen|grenchen|biberist|egerkingen|harkingen|hagendorf|balsthal|selzach|trimbach|subingen|gunzgen|derendingen|recherswil|gretzenbach|daniken|breitenbach|olten|schnottwil|bettlach|welschenrohr|welschenrohr gansbrunnen|wolfwil|kleinlutzel|schonenwerd|winznau|lohn ammannsegg|lostorf|oberbuchsiten|langendorf|gunsberg|lommiswil|riedholz|deitingen|luterbach|ruttenen|bellach|kestenholz|mumliswil|fulenbach|neuendorf|dulliken|dornach|hochwald|battwil|battwil fluh",
  BS: "bale|basel|basel stadt|riehen|bettingen",
  BL: "baselland|bubendorf|pratteln|allschwil|sissach|liestal|muttenz|munchenstein|birsfelden|fullinsdorf|gelterkinden|binningen|arlesheim|laufen|lausen|frenkendorf|langenbruck|arisdorf|buckten|diegten|bockten|itingen|runenberg|ettingen|therwil|zwingen|bottmingen|buus|grellingen",
  SH: "schaffhouse|schaffhausen|stein am rhein|thayngen|beringen|hallau|ramsen|neunkirch|neuhausen|schleitheim|lohningen|wilchingen|buchberg",
  AR: "herisau|heiden|urnasch|waldstatt|teufen|rehetobel|wolfhalden|gais|speicher|walzenhausen",
  AI: "appenzell|oberegg",
  SG: "st gallen|st gall|wil|rapperswil jona|jona|uzwil|niederuzwil|oberuzwil|oberburen|mels|pizolpark|widnau|steinach|rorschach|rorschacherberg|wattwil|sevelen|walenstadt|st margrethen|bad ragaz|sargans|flawil|waldkirch|uznach|heerbrugg|abtwil|schanis|bronschhofen|altstatten|trubbach|schwarzenbach|bazenheid|vattis|vattiz|berneck|schmerikon|rheineck|degersheim|oberriet|thal|diepoldsau|gams|haag|ebnat kappel|wittenbach|brunnadern|unterwasser|kurfirsten|arnegg|nesslau|lichtensteig|goldach|wangs|sennwald|eggersriet|montlingen|zuckenriet|zuzwil|morschwil|rebstein|pfafers|grabs|gommiswald|staad|winkeln|flums|weite",
  GR: "graubunden|bundner|coire|chur|cuira|landquart|davos|davos platz|ilanz|ilanz glion|grusch|arosa|poschiavo|domat|domat ems|schiers|zizers|untervaz|flims|thusis|st moritz|klosters|samedan|maienfeld|lenzerheide|churwalden|scuol|schluein|bonaduz|sils|sils maria|malans|kublis|sedrun|filisur|pany|disentis|disentis muster|zuoz|felsberg|andeer|pontresina|vals|trin|alvaschein|ftan|zernez|seewis|surselva|rhazuns|laax",
  AG: "aarau|baden|baden dattwil|dattwil|villigen|zofingen|zofingue|schafisheim|spreitenbach|suhr|rheinfelden|laufenburg|lenzburg|frick|fricktal|villmergen|wettingen|wurenlingen|untersiggenthal|mohlin|oftringen|oberentfelden|unterentfelden|wurenlos|granichen|aarburg|safenwil|berikon|birrhard|schinznach|lupfig|niederlenz|dintikon|boswil|mellingen|woschnau|dottingen|rothrist|othmarsingen|hunzenschwil|wallbach|kolliken|windisch|brugg windisch|magenwil|kaisten|eiken|boniswil|oberlunkhofen|leuggern|rupperswil|herznach|herznach ueken|bergdietikon|unterkulm|sins|riniken|meisterschwanden|bad zurzach|zurzach|gipf oberfrick|seon|densburen|menziken|remigen|zufikon|fislisbach|kuttigen|boztal|sisseln|mulligen|wolflinswil|uerkheim|zeiningen|villnachern|magden|waltenschwil|tagerig|niederrohrdorf|niederwil|gebenstorf|schoftland|rudolfstetten|seengen|birmenstorf|moriken wildegg|wildegg|endingen|killwangen|murgenthal|zeihen|kaiseraugst|leibstadt|stein aargau|oberwil lieli|distributionsgebiet aarau|oeschgen|strengelbach|oberrohrdorf|muhen",
  TG: "thurgau|frauenfeld|weinfelden|kreuzlingen|bischofszell|arbon|amriswil|sirnach|aadorf|matzingen|sulgen|tagerwilen|steckborn|romanshorn|uttwil|marstetten|diessenhofen|bussnang|ermatingen|guttingen|mullheim|salmsach|wangi|bottighofen|altnau|thundorf|uesslingen|stettfurt|horn|munchwilen|muenchwilen|bettwiesen|eschlikon|oberneunforn|felben wellhausen",
  TI: "agno|tessin|ticino|bellinzona|lugano|quartino|ascona|stabio|tenero|tenero contra|chiasso|locarno|castione|cd castione|castel san pietro|mendrisio|sorengo|barbengo|bioggio|grancia|balerna|biasca|rivera|cadenazzo|manno|camorino|canobbio|giubiasco|savosa|gravesano|monte ceneri|monteceneri|gordola|taverne|serfontana|riazzino|pregassona|paradiso|arbedo|losone",
  VD: "la chataigneraie|vaud|lausanne|lausanne prilly|prilly|vevey|renens|crissier|nyon|le brassus|gland|morges|hautemorges|st legier|payerne|vufflens la ville|montreux|orbe|aclens|la tour de peilz|yverdon|yverdon les bains|aigle|le sentier|etoy|chavannes de bogis|chavannes|bussigny|pully|avenches|puidoux|le mont sur lausanne|noville|epalinges|cheseaux|cheseaux sur lausanne|rolle|mont sur rolle|daillens|henniez|lutry|preverenges|st prex|ecublens|eclepens|romanel|romanel sur lausanne|romanel s lausanne|penthalaz|rennaz|allaman|savigny|genolier|echandens|les diablerets|prangins|lavey|lavey village|vallorbe|biere|oron|oron la ville|chateau d oex|montagny pres yverdon|moudon|etagnieres|chamblon|bursins|la lecherette|assens|echallens|jorat mezieres|blonay|vich|perroy|jongny|essert|essert s champvent|chardonne|grens|signy|nord vaudois|gros de vaud|riviera|riviera chablais vaudois|ste croix|chavornay",
  VS: "wallis|valais|oberwallis|sion|brig|brig glis|glis|naters|monthey|martigny|visp|viege|visperterminen|evionnaz|conthey|sierre|zermatt|crans montana|grachen|st niklaus|herbriggen|vetroz|susten|susten leuk|gampel|vouvry|vionnaz|saxon|riddes|uvrier|grimisuat|orsieres|reckingen|aproz|anniviers|rechy|steg|steg hohtenn|unterbach|obergoms|ernen|collombey|collombey muraz|st maurice|termen|munster",
  NE: "neuchatel|la chaux de fonds|le locle|marin epagnier|buttes|boudry|couvet|le landeron|fleurier|la cote aux fees|cortaillod|cernier|bevaix|st blaise|boudevilliers|la tene|val de travers|fontaines|marin",
  GE: "geneve|geneva|genf|meyrin|plan les ouates|grand lancy|petit lancy|lancy|vernier|bellevue|carouge|onex|chatelaine|fusterie|vessy|chene bourg|chene bougeries|puplinge|le grand saconnex|grand saconnex|thonex|vesenaz|les acacias|plainpalais|bernex|veyrier|le lignon|satigny|avully|collonge bellerive",
  JU: "delemont|porrentruy|les breuleux|glovelier|saignelegier|bassecourt|courgenay|vicques|haute sorne",
  FL: "vaduz|schaan|mauren|balzers|eschen",
};

// Noms portés par plusieurs localités : le premier canton est le défaut.
const AMBIGUS = {
  buchs: "SG|AG|ZH", reinach: "BL|AG", stein: "AG|AR|SH", rickenbach: "LU|ZH|SO|TG|BL",
  kirchberg: "SG|BE", wangen: "ZH|BE|SZ|SO", zell: "LU|ZH", muri: "AG|BE", wohlen: "AG|BE",
  oberdorf: "NW|BL|SO", ruti: "ZH|GL", egg: "ZH|SZ", berg: "SG|TG|ZH", au: "SG|TG|ZH",
  arni: "BE|AG", granges: "SO|VS|VD", gossau: "SG|ZH", rapperswil: "SG|BE",
  pfaffikon: "ZH|SZ", seewen: "SZ|SO", brugg: "AG|BE", lengnau: "AG|BE", bremgarten: "AG|BE",
  eschenbach: "SG|LU", burglen: "UR|TG", schlatt: "ZH|TG", mex: "VD|VS", hauterive: "NE|FR",
  broye: "VD|FR", "la broye": "VD|FR", "regions la broye": "VD|FR", colombier: "NE|VD",
  cressier: "NE|FR", erlenbach: "ZH|BE", oberwil: "BL|ZG|AG", roggwil: "BE|TG", seedorf: "UR|BE",
  hasle: "BE|LU", lohn: "SH|SO", aeschi: "BE|SO", affoltern: "ZH|BE", langnau: "BE|ZH",
  wald: "ZH|AR|BE", wiler: "BE|VS", kilchberg: "ZH|BL", altdorf: "UR|SH", matten: "BE",
  boll: "BE", neuhaus: "SG|BE",
};

const DICO = new Map();
for (const [canton, noms] of Object.entries(PAR_CANTON)) for (const nom of noms.split("|")) DICO.set(nom, [canton]);
for (const [nom, cantons] of Object.entries(AMBIGUS)) DICO.set(nom, cantons.split("|"));

const CODES = new Set([...Object.keys(PAR_CANTON)]);

// Mots placés devant la localité sans en faire partie.
const BRUIT = /^(?:(?:switzerland|suisse|schweiz|restaurant|ristorante|burger king|verteilzentrale|verteilzenzrale|distributionsgebiet|regions?|region|hauptsitz|cd|base aerienne de|de)\s+)+/;

export function normaliser(lieu) {
  return lieu.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim()
    .replace(/\b(?:saint|sankt)\b/g, "st")
    .replace(BRUIT, "");
}

function choisir(cantons, cantonEntreprise) {
  return cantons.includes(cantonEntreprise) ? cantonEntreprise : cantons[0];
}

/**
 * Code du canton (« ZH », « FL » pour le Liechtenstein), ou null si le lieu ne se reconnaît pas.
 * @param {string | null | undefined} lieu
 * @param {string | null} [cantonEntreprise]
 * @returns {string | null}
 */
export function cantonOffre(lieu, cantonEntreprise = null) {
  if (!lieu) return null;
  // « Lugano, TI » : le code donné après la virgule fait foi.
  const code = lieu.match(/,\s*([A-Z]{2})\s*$/)?.[1];
  if (code && CODES.has(code)) return code;
  const mots = normaliser(lieu.split(/[,(]/)[0]).split(" ").filter(Boolean);
  // Le début le plus long qui soit une localité : « bern brunnen » → « bern ».
  for (let n = mots.length; n > 0; n--) {
    const trouve = DICO.get(mots.slice(0, n).join(" "));
    if (trouve) return choisir(trouve, cantonEntreprise);
  }
  // Sinon, une localité citée plus loin (« Bahnhof Bern », « Tribschen Luzern »),
  // seulement si elle ne désigne qu'un canton.
  const vus = new Set();
  for (const m of mots) { const t = DICO.get(m); if (t && t.length === 1) vus.add(t[0]); }
  return vus.size === 1 ? [...vus][0] : null;
}

/**
 * Le canton enregistré avec une offre (filtre d'Explorer, pages /emploi) :
 * celui du lieu de travail. Sans lieu publié, celui de l'entreprise, sauf si
 * elle est présente partout (« CH »). Un lieu non reconnu reste sans canton.
 * @param {string | null | undefined} lieu
 * @param {string | null} [cantonEntreprise]
 * @returns {string | null}
 */
export function cantonPoste(lieu, cantonEntreprise = null) {
  if (lieu?.trim()) return cantonOffre(lieu, cantonEntreprise);
  return cantonEntreprise && cantonEntreprise !== "CH" ? cantonEntreprise : null;
}
