import { StringDecoder } from "node:string_decoder";
// Moteur de synchronisation des offres d'emploi.
//
// Lit le flux officiel de l'outil de recrutement de chaque entreprise (table
// sources_offres), ne garde que la Suisse, et compare avec la base :
//   - offre nouvelle  → ajoutée (titre, lieu, taux, contrat, aperçu du poste, lien)
//   - offre modifiée  → mise à jour
//   - offre disparue  → désactivée (jamais supprimée : les statistiques restent)
// Le texte complet n'est pas recopié : un aperçu de deux ou trois phrases sur
// le poste, et « En savoir plus » mène à l'offre originale, chez l'employeur.
//
// Deux portes d'entrée, un seul moteur :
//   - scripts/synchro-offres.mjs : en ligne de commande (« on synchronise ») ;
//   - src/app/api/cron/synchro-offres : chaque nuit, lancé par Vercel.
//
// Modèle validé par Luc : Kellerhals Carrard (2026-11-21).

import http from "node:http";
import https from "node:https";
import zlib from "node:zlib";
import { agentPour } from "./certificats.mjs";
import { messageErreur, aReprendre, tropDePannes, JOURS_SANS_LECTURE } from "./pannes.mjs";
import { metierOffre } from "./metiers.mjs";
import { cantonOffre, cantonPoste } from "./cantons.mjs";
import { RefusRobots, verifierRobots, brancherCarnet } from "./robots.mjs";
import { langueOffre, phrasesCommunes, lieuEnSuisse, NOMMEES, entites, texte, CANDIDATURE_SPONTANEE, titrePropre, SUISSE, TACHES, ACCROCHE, presenteEntreprise, resume, taux, contrat, offre } from "./regles.mjs";

// Base et options de la passe en cours (une passe à la fois par processus).
let db;
let complet = false;
// Heure limite de la passe (tâche de nuit : la fonction est tuée à 300 s).
// Au-delà, plus aucune page n'est demandée : l'entreprise en cours s'arrête
// proprement au lieu d'être coupée net, et ce qui est déjà lu est gardé.
let finPasse = Infinity;

const AGENT = "Mozilla/5.0 (compatible; WorkieSync/1.0; +https://www.workie.ch)";
const EN_PARALLELE = 10; // entreprises traitées en même temps (chacune sur son propre site)

// ─── Outils communs ──────────────────────────────────────────────────
const pause = ms => new Promise(r => setTimeout(r, ms));
// Texte d'un fragment HTML : balises retirées, codes décodés, espaces resserrées.
const propreHtml = s => entites((s ?? "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
/**
 * Requête HTTP simple, comme `curl` : seulement les en-têtes qu'on écrit.
 * `fetch` de Node ajoute de lui-même des en-têtes de navigateur
 * (sec-fetch-mode: cors…) que Workday refuse d'un client serveur (429),
 * alors qu'il accepte la même demande sans eux. On s'identifie toujours
 * clairement (WorkieSync), on ne se fait passer pour rien d'autre.
 */
async function requete(url, options = {}, redirections = 5) {
  await verifierRobots(url, u => requeteBrute(u, {}, 5, requeteBrute));
  return requeteBrute(url, options, redirections);
}
// `suivre` : une redirection repasse par le contrôle des consignes du site
// d'arrivée. Seule la lecture de robots.txt elle-même en est dispensée.
function requeteBrute(url, { method = "GET", headers = {}, body, surMorceau } = {}, redirections = 5, suivre = requete) {
  return new Promise((resoudre, rejeter) => {
    const u = new URL(url);
    const corps = body === undefined ? undefined : Buffer.from(body);
    const req = (u.protocol === "http:" ? http : https).request(u, {
      method, timeout: 20000, agent: agentPour(u.hostname),
      headers: { "User-Agent": AGENT, "Accept-Encoding": "gzip, deflate, br", ...headers, ...(corps ? { "Content-Length": corps.length } : {}) },
    }, rep => {
      if (rep.statusCode >= 300 && rep.statusCode < 400 && rep.headers.location && redirections > 0) {
        rep.resume();
        return resoudre(suivre(new URL(rep.headers.location, u).toString(), { method: rep.statusCode === 303 ? "GET" : method, headers, body: rep.statusCode === 303 ? undefined : body, surMorceau }, redirections - 1, suivre));
      }
      const enc = rep.headers["content-encoding"];
      const flux = enc === "gzip" ? rep.pipe(zlib.createGunzip()) : enc === "deflate" ? rep.pipe(zlib.createInflate()) : enc === "br" ? rep.pipe(zlib.createBrotliDecompress()) : rep;
      // Lecture au fil de l'eau : le texte part par morceaux vers `surMorceau`
      // au lieu d'être gardé en entier. Pour les très gros flux (EY : 138 Mo
      // pour le monde entier), tout garder puis découper faisait dépasser la
      // mémoire de la fonction de nuit, qui était tuée avant d'écrire quoi que
      // ce soit.
      if (surMorceau && rep.statusCode >= 200 && rep.statusCode < 300) {
        const decodeur = new StringDecoder("utf8");
        flux.on("data", m => surMorceau(decodeur.write(m)));
        flux.on("error", rejeter);
        flux.on("end", () => { surMorceau(decodeur.end()); resoudre({ ok: true, status: rep.statusCode, url, text: async () => "", json: async () => null }); });
        return;
      }
      const morceaux = [];
      flux.on("data", m => morceaux.push(m));
      flux.on("error", rejeter);
      flux.on("end", () => {
        // Jeu de caractères annoncé (en-tête ou balise meta) : quelques sites
        // suisses servent encore du Latin-1 (UNIGE), lu en UTF-8 il donnait
        // « Biblioth�caire ».
        const brut = Buffer.concat(morceaux);
        const annonce = (String(rep.headers["content-type"] ?? "").match(/charset=([\w-]+)/i)?.[1] ?? brut.subarray(0, 2048).toString("latin1").match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ?? "utf-8").toLowerCase();
        const txt = /^(iso-8859-1|latin1|windows-1252|iso-8859-15)$/.test(annonce) ? brut.toString("latin1") : brut.toString("utf8");
        resoudre({ ok: rep.statusCode >= 200 && rep.statusCode < 300, status: rep.statusCode, url, text: async () => txt, json: async () => JSON.parse(txt) });
      });
    });
    req.on("timeout", () => req.destroy(new Error("délai dépassé")));
    req.on("error", rejeter);
    req.end(corps);
  });
}

async function lireUrl(url, init = {}, essais = 4) {
  if (Date.now() > finPasse) throw new Error("passe terminée : reprise à la passe suivante");
  for (let i = 1; ; i++) {
    let r;
    try {
      r = await requete(url, { ...init, headers: { "Accept-Language": "fr-CH,fr;q=0.9,de;q=0.8,en;q=0.7", ...(init.headers ?? {}) } });
    } catch (e) {
      if (i >= essais || e instanceof RefusRobots || /robots\.txt/.test(e.message)) throw e;
      await pause(4000 * i);
      continue;
    }
    if (r.ok) return r;
    if (i >= essais || (r.status !== 429 && r.status < 500)) throw new Error(`${r.status} ${url}`);
    await pause(4000 * i);
  }
}
const json = async (url, init) => (await lireUrl(url, { ...init, headers: { "Content-Type": "application/json", Accept: "application/json", ...(init?.headers ?? {}) } })).json();


// ─── Lecteurs, un par outil ──────────────────────────────────────────
// Chacun rend la liste des offres en Suisse. `html` peut être omis quand le
// détail coûte une requête par offre : on ne le lit alors que pour les
// nouvelles offres (voir `detail`).
const DETAILS_WORKDAY = new Map();
// Pages lues une seule fois par passage quand plusieurs fiches partagent un
// portail (Swatch Group : Omega, Longines, Tissot… lisent les mêmes 153
// offres et ne gardent que les leurs). Sans ce partage, chaque fiche relisait
// tout le portail : huit fois plus de requêtes chaque nuit. Durée courte :
// une passe suivante relit la version du jour.
const PAGES_PARTAGEES = new Map();
async function lirePagePartagee(url) {
  const ici = PAGES_PARTAGEES.get(url);
  if (ici && Date.now() - ici.t < 20 * 60_000) return ici.p;
  if (PAGES_PARTAGEES.size > 3000) PAGES_PARTAGEES.clear();
  const p = lireUrl(url).then(r => r.text());
  PAGES_PARTAGEES.set(url, { t: Date.now(), p });
  p.catch(() => PAGES_PARTAGEES.delete(url));
  return p;
}
const SUISSE_WORKDAY ="187134fccb084a0ea9b4b95f23890dbe";
const TITRE_POSTE = /(\d{2,3}\s*[-–à]?\s*\d{0,3}\s*%|\((m|w|f|h|d|x|a)(\s*[\/|,]\s*(m|w|f|h|d|x|a))+\)|\b(h\/f|f\/h|m\/w|w\/m|m\/f)\b|\(a\)|\(all genders\)|\b(EFZ|CFC|AFP|EBA)\b)/i;
const SUISSE_PAYS = /^(ch|che|switzerland|schweiz|suisse|svizzera)$/i;
// Lieu écrit librement (« 1302 Vufflens-la-Ville », « Jumbo Oron et Jumbo
// Vevey », « Fahrzeugstandort: Winznau oder Raum Olten ») : le premier lieu
// cité, sans NPA, enseigne ni type d'établissement (« Jumbo », « Altersheim »).
function villeLibre(texteLieu) {
  const premier = (texteLieu ?? "").replace(/^[^:]{2,30}:\s*/, "").split(/\s+(?:oder|et|und|ou|e|&)\s+|[,/;–]|\s-\s/)[0]?.trim() ?? "";
  // Mots qui précèdent la ville : NPA, enseigne, type d'établissement.
  const mots = premier.split(/\s+/).filter(Boolean);
  while (mots.length && /^(\d{4}|jumbo|obi|bauhaus|coop|migros|altersheim|industriebetrieb|industrie|spital|klinik|springer|für|die|regionen?|raum|fahrzeugstandort)$/i.test(mots[0])) mots.shift();
  if (!mots.length || !/^\p{Lu}/u.test(mots[0]) || /^(Absprache|Suisse|Schweiz|Romandie)$/i.test(mots[0])) return null;
  // « Zürich Letzipark » : la ville, sans le centre commercial.
  if (mots.length > 1 && SUISSE.test(mots[0]) && !SUISSE.test(mots.join(" ").replace(mots[0], "").trim())) return mots[0];
  const ville = mots.join(" ");
  return ville.length <= 40 ? ville : null;
}
// Succursale → ville : « CAMION TRANSPORT Rümlang Getränkelogistik » → Rümlang ;
// les noms qui ne sont pas des villes passent par la table (« Léman »).
function villeSuccursale(societe, table, prefixe) {
  const nom = (societe ?? "").replace(new RegExp(`^${prefixe ?? ""}\\s*`, "i"), "").trim();
  for (const [cle, ville] of Object.entries(table)) if (nom.toLowerCase().startsWith(cle.toLowerCase())) return ville || undefined;
  return villeLibre(nom.split(/\s+/)[0]) ?? undefined;
}
/** Numéro de l'offre chez SuccessFactors → sa page sur le site de l'employeur (site Craft : liste publique, numéro lu dans le lien « Postuler »). */
async function pagesParNumero({ api, site, section, type }) {
  const uris = new Set();
  for (let offset = 0; offset < 3000; offset += 200) {
    const query = `query JobsFilter { entries(section: "${section}", orderBy: "title ASC", limit: 200, offset: ${offset}) { id ... on ${type} { uri jobsArbeitsortLand } } }`;
    const d = await json(api, { method: "POST", body: JSON.stringify({ query }) });
    const lot = d?.data?.entries;
    if (!lot) throw new Error(`liste des pages illisible : ${api}`);
    for (const e of lot) if (e.uri && SUISSE_PAYS.test(e.jobsArbeitsortLand ?? "")) uris.add(e.uri);
    if (lot.length < 200) break;
  }
  const trouvees = new Map(), file = [...uris];
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (file.length) {
      const url = site + file.shift();
      const numero = (await (await lireUrl(url)).text()).match(/career_job_req_id=(\d+)/)?.[1];
      if (numero && !trouvees.has(numero)) trouvees.set(numero, url);
      await pause(150);
    }
  }));
  return trouvees;
}

const LECTEURS = {
  // Phenom : la recherche publique que la page carrière interroge elle-même
  // (/widgets, « refineSearch »), filtrée sur la Suisse quand le site a un
  // filtre de pays. Le texte vient de la page de l'offre, qui est aussi le lien.
  // `toutSuisse` : site d'une entreprise seulement suisse (Sunrise), sans filtre.
  // `employeur` : motif de l'entité qui recrute (Allianz Suisse parmi Allianz).
  async phenom({ hote, chemin, langue, pays = "global", filtre, toutSuisse, employeur }) {
    const motif = employeur ? new RegExp(employeur, "i") : null;
    const liste = [];
    for (let de = 0; de < 3000; de += 50) {
      const r = await json(`https://${hote}/widgets`, { method: "POST", body: JSON.stringify({ lang: langue, deviceType: "desktop", country: pays, pageName: "search-results", ddoKey: "refineSearch", sortBy: "", subsearch: "", from: de, jobs: true, counts: true, all_fields: [], size: 50, clearAll: false, jdsource: "facets", isSliderEnable: false, pageId: "page20", siteType: "external", keywords: "", global: true, selected_fields: filtre ?? {}, locationData: {} }) });
      const lot = r.refineSearch?.data?.jobs ?? [];
      liste.push(...lot);
      if (lot.length < 50 || liste.length >= (r.refineSearch?.totalHits ?? 0)) break;
      await pause(300);
    }
    return liste
      .filter(o => filtre || toutSuisse || SUISSE.test(`${o.country ?? ""} ${o.cityStateCountry ?? ""}`))
      .filter(o => !motif || motif.test(o.employingEntity ?? ""))
      .map(o => {
        const url = `https://${hote}/${chemin}/job/${o.jobSeqNo}`;
        return {
          ref: String(o.jobSeqNo), titre: o.title,
          // Offre sur plusieurs sites (Roche : Bâle et Welwyn) : le lieu suisse,
          // pas le premier de la liste.
          lieu: ([...(o.multi_location ?? []), ...(o.multi_location_array ?? []).map(l => l?.location ?? l)].find(l => typeof l === "string" && SUISSE.test(l))?.split(",")[0]) ?? o.city, contrat: o.type, date: o.postedDate, url,
          detail: async () => {
            const page = await (await lireUrl(url)).text();
            const ddo = page.match(/phApp\.ddo\s*=\s*(\{[\s\S]*?\});\s*phApp/)?.[1];
            let html = "";
            try { html = JSON.parse(ddo).jobDetail?.data?.job?.description ?? ""; } catch { /* page sans détail lisible */ }
            return { html };
          },
        };
      });
  },

  // Cornerstone (csod.com) : la page carrière publique porte le jeton
  // anonyme que son propre moteur de recherche utilise ; on fait la même
  // recherche qu'elle. Lien = la page de l'offre, jamais le formulaire.
  async cornerstone({ compte, site = 1 }) {
    const page = await (await lireUrl(`https://${compte}.csod.com/ux/ats/careersite/${site}/home?c=${compte}`)).text();
    const jeton = page.match(/"token":"([^"]+)/)?.[1], nuage = page.match(/"cloud":"([^"]+)/)?.[1];
    const cultureId = Number(page.match(/"cultureID":(\d+)/)?.[1] ?? 1), cultureName = page.match(/"cultureName":"([^"]+)/)?.[1] ?? "en-US";
    if (!jeton || !nuage) throw new Error("Cornerstone : jeton introuvable");
    const offres = [];
    for (let n = 1; n < 40; n++) {
      const r = await json(`${nuage}rec-job-search/external/jobs`, { method: "POST", headers: { Authorization: `Bearer ${jeton}` }, body: JSON.stringify({ careerSiteId: site, careerSitePageId: site, pageNumber: n, pageSize: 50, cultureId, cultureName, searchText: "", states: [], countryCodes: [], cities: [], placeID: "", radius: null, postingsWithinDays: null, customFieldCheckboxKeys: [], customFieldDropdowns: [], customFieldRadios: [] }) });
      const lot = r.data?.requisitions ?? [];
      offres.push(...lot);
      if (lot.length < 50 || offres.length >= (r.data?.totalCount ?? 0)) break;
      await pause(300);
    }
    return offres
      .map(o => ({ o, l: (o.locations ?? []).find(l => !l.country || /^ch$/i.test(l.country)) }))
      .filter(({ o, l }) => l && ((o.locations ?? []).some(x => /^ch$/i.test(x.country ?? "")) || lieuEnSuisse(`${l.city}, ${l.state ?? ""}`, { cantons: true })))
      .map(({ o, l }) => ({
        // Texte à plat : la rubrique d'ouverture (« Votre mission ») et un
        // avertissement administratif en tête sont retirés.
        ref: String(o.requisitionId), titre: o.displayJobTitle, lieu: l.city,
        html: (o.externalDescription ?? "")
          .replace(/^\s*Information importante au préalable[\s\S]*?formation dans le métier suivant\s*:\s*[\s\S]*?\b(?:CFC|AFP)\s+/i, "")
          .replace(/^\s*Information importante au préalable[\s\S]*?(?=Votre mission|Ihre Mission|Your mission)/i, "")
          .replace(/^\s*(Mission du poste|Votre mission|Ihre Mission|Your mission|Vos missions|Ihre Aufgaben|Mission)\s*:?\s*(?=\p{Lu})/iu, ""),
        url: `https://${compte}.csod.com/ux/ats/careersite/${site}/home/requisition/${o.requisitionId}?c=${compte}`,
      }));
  },

  // https://<compte>.jobs.personio.com/xml : flux public complet.
  async personio({ compte }, entreprise) {
    const lire = async q => (await lireUrl(`https://${compte}.jobs.personio.com/xml${q}`)).text();
    const [xml, origine] = [await lire("?language=fr"), await lire("")];
    const champ = (bloc, nom) => (bloc.match(new RegExp(`<${nom}>([\\s\\S]*?)</${nom}>`)) ?? [])[1]?.replace(/<!\[CDATA\[|\]\]>/g, "").trim() ?? null;
    const premierTexte = b => {
      const sections = [...b.matchAll(/<jobDescription>([\s\S]*?)<\/jobDescription>/g)].map(([, x]) => ({ nom: champ(x, "name") ?? "", html: champ(x, "value") ?? "" }));
      if (!sections.length) return "";
      return (sections.find(x => TACHES.test(x.nom)) ?? sections.find(x => !presenteEntreprise(texte(x.html)[0] ?? "", entreprise)) ?? sections[0]).html;
    };
    const texteOrigine = new Map([...origine.matchAll(/<position>([\s\S]*?)<\/position>/g)].map(([, b]) => [champ(b, "id"), premierTexte(b)]));
    const CONTRATS = { permanent: "permanent", temporary: "fixed-term", intern: "internship", trainee: "internship", freelance: "freelance" };
    return [...xml.matchAll(/<position>([\s\S]*?)<\/position>/g)].map(([, b]) => ({
      ref: champ(b, "id"), titre: champ(b, "name") ?? "", lieu: champ(b, "office"),
      contrat: CONTRATS[champ(b, "employmentType")], date: champ(b, "createdAt"),
      html: premierTexte(b) || texteOrigine.get(champ(b, "id")) || "",
      url: `https://${compte}.jobs.personio.com/job/${champ(b, "id")}?language=fr`,
    }));
  },

  // Workday : interface publique de la page carrière, filtre pays = Suisse.
  // `employeur` : pour un portail de groupe (Richemont), le motif du nom de
  // l'employeur (hiringOrganization) à garder ; les détails sont mis en
  // mémoire pour que chaque Maison ne relise pas les offres des autres.
  async workday({ hote, tenant, site, employeur }) {
    const motifEmployeur = employeur ? new RegExp(employeur, "i") : null;
    const base = `https://${hote}/wday/cxs/${tenant}/${site}`;
    // Le filtre « pays » n'a pas le même nom partout (Location_Country,
    // locationCountry, ou un filtre de lieux). On demande d'abord la liste des
    // filtres de ce site et l'on y cherche la valeur « Suisse ».
    const filtres = (await json(`${base}/jobs`, { method: "POST", body: JSON.stringify({ appliedFacets: {}, limit: 1, offset: 0, searchText: "" }) })).facets ?? [];
    // Toutes les valeurs « Suisse », même imbriquées (Richemont range le pays
    // sous locationMainGroup) ; un paramètre de pays passe avant les autres.
    const candidats = [];
    const chercher = (liste, parametre) => {
      for (const f of liste ?? []) {
        const p = f.facetParameter ?? parametre;
        if (f.id && /^(switzerland|suisse|schweiz|svizzera)$/i.test((f.descriptor ?? "").trim()) && p) candidats.push({ [p]: [f.id] });
        chercher(f.values, p);
      }
    };
    chercher(filtres);
    const filtre = candidats.find(c => /country/i.test(Object.keys(c)[0])) ?? candidats[0] ?? null;
    // Sans filtre de pays (certains sites ne proposent que des villes), on
    // parcourt toutes les offres et l'on garde celles situées en Suisse ;
    // une offre « 3 Locations » est vérifiée sur son détail.
    // Workday ne donne le total qu'à la première page (0 ensuite) : on le garde.
    let liste = [], total = Infinity;
    for (let offset = 0; offset < 2000; offset += 20) {
      const page = await json(`${base}/jobs`, { method: "POST", body: JSON.stringify({ appliedFacets: filtre ?? {}, limit: 20, offset, searchText: "" }) });
      liste.push(...(page.jobPostings ?? []));
      if (offset === 0 && page.total) total = page.total;
      if ((page.jobPostings ?? []).length < 20 || liste.length >= total) break;
      await pause(300);
    }
    if (!filtre) liste = liste.filter(p => SUISSE.test(p.locationsText ?? "") || /^\d+ (locations|standorte|lieux)/i.test(p.locationsText ?? ""));
    return liste.map(p => ({
      ref: (p.bulletFields?.[0] ?? p.externalPath).toString(), titre: p.title, lieu: p.locationsText,
      url: `https://${hote}/${site}${p.externalPath}`,
      detail: async () => {
        const cle = `${base}${p.externalPath}`;
        if (!DETAILS_WORKDAY.has(cle)) DETAILS_WORKDAY.set(cle, json(cle));
        const { jobPostingInfo: j, hiringOrganization: h } = await DETAILS_WORKDAY.get(cle);
        if (motifEmployeur && !motifEmployeur.test((h?.name ?? "").replace(/^C\d+\s+/, ""))) return { suisse: false };
        const lieuxSuisses = [j.location, ...(j.additionalLocations ?? [])].filter(l => l && SUISSE.test(l));
        const suisse = j.country?.id ? j.country.id === SUISSE_WORKDAY || lieuxSuisses.length > 0 : SUISSE.test(p.locationsText ?? "") || lieuxSuisses.length > 0;
        return { html: j.jobDescription, contrat: j.timeType, date: j.startDate, url: j.externalUrl ?? undefined, suisse, lieu: lieuxSuisses[0] ?? j.location };
      },
    }));
  },

  // SmartRecruiters : API publique des annonces, filtre pays = ch.
  // `departements` / `sauf` : groupe aux établissements distincts (cliniques de
  // Swiss Medical Network) : seulement ceux de la fiche, ou tous sauf ceux qui
  // ont leur propre fiche. Motifs sur le département ou la marque.
  async smartrecruiters({ compte, departements, sauf }) {
    const nomEtab = p => [p.department?.label, ...(p.customField ?? []).filter(f => /brand/i.test(f.fieldLabel ?? "")).map(f => f.valueLabel)].filter(Boolean).join(" | ");
    const garder = departements ? new RegExp(departements, "i") : null, ecarter = sauf ? new RegExp(sauf, "i") : null;
    const liste = [];
    for (let offset = 0; ; offset += 100) {
      const page = await json(`https://api.smartrecruiters.com/v1/companies/${compte}/postings?country=ch&limit=100&offset=${offset}`);
      liste.push(...(page.content ?? []));
      if (liste.length >= (page.totalFound ?? 0) || !(page.content ?? []).length) break;
    }
    return liste.filter(p => (!garder || garder.test(nomEtab(p))) && !(ecarter && ecarter.test(nomEtab(p)))).map(p => ({
      ref: p.id, titre: p.name, lieu: p.location?.city, contrat: p.typeOfEmployment?.label, date: p.releasedDate,
      url: `https://jobs.smartrecruiters.com/${compte}/${p.id}`,
      detail: async () => {
        const d = await json(`https://api.smartrecruiters.com/v1/companies/${compte}/postings/${p.id}`);
        const s = d.jobAd?.sections ?? {};
        // L'offre elle-même, jamais le formulaire : `applyUrl` et le paramètre
        // « oga » mènent droit au formulaire de candidature en un clic.
        const page = (d.postingUrl ?? "").replace(/\?.*$/, "");
        return { html: `${s.jobDescription?.text ?? ""}`, url: page || undefined };
      },
    }));
  },

  // Greenhouse : API publique du tableau d'offres, texte compris.
  async greenhouse({ compte }) {
    const d = await json(`https://boards-api.greenhouse.io/v1/boards/${compte}/jobs?content=true`);
    return (d.jobs ?? []).filter(j => SUISSE.test(j.location?.name ?? "")).map(j => ({
      ref: j.id, titre: j.title, lieu: j.location?.name, date: j.first_published ?? j.updated_at,
      html: entites(j.content ?? ""), url: j.absolute_url,
    }));
  },

  // Lever : API publique des annonces.
  async lever({ compte }) {
    // Deux serveurs : américain et européen (jobs.eu.lever.co).
    const d = await json(`https://api.lever.co/v0/postings/${compte}?mode=json`).catch(e => {
      if (/^404/.test(e.message)) return json(`https://api.eu.lever.co/v0/postings/${compte}?mode=json`);
      throw e;
    });
    return (Array.isArray(d) ? d : []).filter(j => j.country === "CH" || SUISSE.test(j.categories?.location ?? "")).map(j => ({
      ref: j.id, titre: j.text, lieu: j.categories?.location, contrat: j.categories?.commitment, date: j.createdAt,
      html: j.description ?? "", url: j.hostedUrl,
    }));
  },

  // SAP SuccessFactors (sites carrière « Career Site Builder ») : le fichier
  // /sitemal.xml est le flux d'offres publié pour Google Jobs, texte compris.
  // Une seule requête par entreprise.
  // Le flux est lu offre par offre, sans jamais le garder en entier : celui
  // d'EY fait 138 Mo (le monde entier) et seule la Suisse nous intéresse.
  // `marque` : motif cherché dans le texte de l'offre, pour une société d'un
  // groupe qui publie sur le portail commun (PostFinance chez la Poste,
  // Protekta chez la Mobilière, Wincasa chez Implenia).
  // `exclure` : l'inverse, pour le groupe dont une société a sa propre fiche
  // (Nespresso retiré de Nestlé).
  async successfactors({ site, cantons, marque, exclure }) {
    const filtreMarque = marque ? new RegExp(marque, "i") : null;
    const filtreExclu = exclure ? new RegExp(exclure, "i") : null;
    const champ = (b, n) => (b.match(new RegExp(`<${n}>([\\s\\S]*?)</${n}>`)) ?? [])[1]?.replace(/<!\[CDATA\[|\]\]>/g, "").trim() ?? "";
    const offres = new Map();
    let reste = "";
    const lire = morceau => {
      reste += morceau;
      let fin;
      while ((fin = reste.indexOf("</item>")) !== -1) {
        const debut = reste.lastIndexOf("<item>", fin);
        if (debut !== -1) {
          const b = reste.slice(debut + 6, fin);
          const lieu = champ(b, "g:location");
          const texteMarque = filtreMarque || filtreExclu ? entites(champ(b, "description")).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ") : "";
          if (lieuEnSuisse(lieu, { cantons }) && (!filtreMarque || filtreMarque.test(texteMarque)) && !(filtreExclu && filtreExclu.test(texteMarque))) {
            const ref = champ(b, "g:id") || champ(b, "guid");
            // « Data-&amp;-AI » : le lien est du XML, à décoder comme le reste.
            const url = entites(champ(b, "link"));
            offres.set(ref, {
              lieu, ref, titre: champ(b, "title").replace(/\s*\((?:[^()]|\([^()]*\))*\)\s*$/, ""), html: entites(champ(b, "description")), url,
              // Flux qui ne donne que le pays (« CH », La Poste) : la page de
              // l'offre liste ses sites « Berne|Berne|BE|Suisse|CHE | … » ;
              // on prend le premier qui n'est pas le télétravail.
              // Même lecture quand le flux donne une région et non une ville
              // (« Centre Vaudois », « Suisse orientale », « Distributionsgebiet
              // Aarau », « March und Höfe »).
              ...((/^(CH|CHE|Schweiz|Suisse|Svizzera|Switzerland)(,\s*CH)?$/i.test(lieu.trim())
                || /\b(centre|région|region|gebiet|vaudois|romandie|orientale|ostschweiz|zentralschweiz|westschweiz|march)\b/i.test(lieu)) && url ? {
                detail: async () => {
                  const page = entites(await (await lireUrl(url)).text());
                  const ville = [...page.matchAll(/([\p{L}][\p{L} .'/-]{1,40})\|[^|<>]{0,40}\|[A-Z]{2}\|[^|<>]{0,30}\|CHE/gu)]
                    .map(m => m[1].trim()).find(v => !/home.?office|télétravail|telelavoro/i.test(v));
                  return ville ? { lieu: ville } : {};
                },
              } : {}),
            });
          }
        }
        reste = reste.slice(fin + 7);
      }
      // Rien de complet en attente : on ne garde que l'offre commencée.
      const ouvert = reste.lastIndexOf("<item>");
      reste = ouvert === -1 ? reste.slice(-16) : reste.slice(ouvert);
    };
    // Une nouvelle tentative relit tout depuis le début ; les doublons se
    // fondent par référence.
    await lireUrl(`${site.replace(/\/$/, "")}/sitemal.xml`, { surMorceau: m => lire(m) });
    return [...offres.values()].sort((a, b) => String(a.ref).localeCompare(String(b.ref), "en", { numeric: true }));
  },

  // Prospective (outil suisse) : interface publique du « career center » que la
  // page carrière de l'entreprise charge elle-même. Les groupes (Coop, fenaco)
  // publient toutes leurs sociétés dans un même flux : `attribut` désigne le
  // champ « entreprise », `garder` / `exclure` les sociétés à prendre ou non.
  // `attributPays` : chez certains (Bühler), le champ « pays » donne le pays du
  // siège pour toutes les offres ; le vrai pays est dans un filtre du site.
  // SuccessFactors, ancienne version (« careerN.successfactors.eu/career
  // ?company=… »). Flux XML public de la page carrière : titre, texte,
  // référence, date et champs propres au client (pays, ville…). Le lien
  // publié est la page de l'offre chez SuccessFactors, celle où l'on postule.
  // `toutSuisse` : l'employeur n'a d'offres qu'en Suisse et son flux ne
  // donne pas le pays (UNIL, Ville de Zurich).
  // `pages` : l'employeur affiche ses offres sur son propre site (Pilatus) et
  // les adresses du flux y mènent à une page introuvable. On retient la page
  // officielle qui porte le même numéro ; sans page, l'offre n'est pas publiée.
  async sfclassique({ hote, compte, toutSuisse, pages }) {
    const parNumero = pages ? new Map() : null;
    // Une liste par langue du site : certains postes n'existent que dans une.
    for (const p of pages ?? []) for (const [n, u] of await pagesParNumero(p)) if (!parNumero.has(n)) parNumero.set(n, u);
    const base = `https://${hote}/career?company=${encodeURIComponent(compte)}`;
    // Le flux ne rend que les offres publiées dans la langue demandée (UNIL :
    // 8 en français, 14 en anglais). On lit les trois, fusion par référence,
    // le français d'abord.
    const blocs = [];
    for (const lang of ["fr_FR", "de_DE", "en_US"]) {
      const xml = await (await lireUrl(`${base}&career_ns=job_listing_summary&resultType=XML&lang=${lang}`)).text();
      blocs.push(...[...xml.matchAll(/<Job>([\s\S]*?)<\/Job>/g)].map(m => m[1]));
      await pause(300);
    }
    const cdata = v => (v ?? "").replace(/<!\[CDATA\[|\]\]>/g, "").trim();
    const vuesRef = new Set();
    return blocs.map(b => {
      const champ = n => cdata((b.match(new RegExp(`<${n}>([\\s\\S]*?)</${n}>`)) ?? [])[1]);
      const libres = Object.fromEntries([...b.matchAll(/<label>([\s\S]*?)<\/label>\s*<value>([\s\S]*?)<\/value>/g)].map(([, l, v]) => [cdata(l).toLowerCase(), entites(cdata(v))]));
      const pays = Object.entries(libres).find(([l]) => /country|land|pays/.test(l))?.[1];
      if (pays ? !SUISSE_PAYS.test(pays) : !toutSuisse) return null;
      const lieu = Object.entries(libres).find(([l]) => /^(city|ort|ville|posting location|location|standort|arbeitsort)/.test(l))?.[1];
      const ref = champ("ReqId");
      if (!ref || vuesRef.has(ref) || (parNumero && !parNumero.has(ref))) return null;
      vuesRef.add(ref);
      const [m, j, a] = champ("Posted-Date").split("/");
      return ref ? {
        ref, titre: entites(champ("JobTitle")), lieu, html: champ("Job-Description"),
        contrat: Object.entries(libres).filter(([l]) => /employment|schedule|rate|taux|pensum|type/.test(l)).map(([, v]) => v).join(" "),
        date: a ? `${a}-${m.padStart(2, "0")}-${j.padStart(2, "0")}` : undefined,
        url: parNumero?.get(ref) ?? `${base}&career_job_req_id=${ref}&career_ns=job_listing&navBarLevel=JOB_SEARCH`,
        // Flux sans texte (Manor) : le texte se lit sur la page de l'offre,
        // dans son bloc « jobdescription ».
        detail: champ("Job-Description") ? undefined : async () => {
          const page = await (await lireUrl(`${base}&career_job_req_id=${ref}&career_ns=job_listing&navBarLevel=JOB_SEARCH`)).text();
          const suite = page.split('class="jobdescription"')[1]?.replace(/^[^>]*>/, "") ?? "";
          const bloc = suite.split(/<p class="job-location"|<div class="clear clearfix"|class="applylink|id="similar-jobs|id="footer"/i)[0];
          const lieu = propreHtml((suite.split('class="job-location"')[1] ?? "").replace(/^[^>]*>/, "").split(/<\/p>/i)[0]).split(",")[0].trim();
          // Nouveau gabarit (positions.manor.ch…) : l'adresse schema.org, « Ville, CH ».
          const adresse = (page.match(/itemprop="streetAddress" content="([^"]+)"/) ?? [])[1];
          const lieuSchema = adresse ? entites(adresse).replace(/,\s*(CH|Schweiz|Suisse|Switzerland)\s*$/i, "").trim() : "";
          return { html: bloc.slice(0, 20000) || undefined, lieu: lieu || lieuSchema || undefined };
        },
      } : null;
    }).filter(Boolean);
  },

  // Oracle Recruiting Cloud (« …oraclecloud.com/hcmUI/CandidateExperience »).
  // Interface publique de la page carrière : liste filtrée sur le lieu
  // (`lieu` : identifiant de pays du site), puis détail pour le texte. Le
  // lien publié est la page de l'offre sur le site carrière de l'employeur.
  async oracle({ hote, site, lieu, langue = "en" }) {
    const api = `https://${hote}/hcmRestApi/resources/latest`;
    const offres = [];
    for (let offset = 0; offset < 2000; offset += 100) {
      const d = await json(`${api}/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=${site},facetsList=LOCATIONS,limit=100,offset=${offset}${lieu ? `,locationId=${lieu}` : ""}`);
      const liste = d.items?.[0]?.requisitionList ?? [];
      offres.push(...liste);
      if (liste.length < 100) break;
      await pause(300);
    }
    return offres.filter(r => !r.PrimaryLocationCountry || r.PrimaryLocationCountry === "CH" || (r.secondaryLocations ?? []).some(l => l.CountryCode === "CH")).map(r => ({
      ref: r.Id, titre: r.Title, lieu: (r.PrimaryLocationCountry === "CH" ? r.PrimaryLocation : "")?.replace(/,\s*(Switzerland|Suisse|Schweiz)$/i, ""),
      contrat: [r.JobSchedule, r.ContractType, r.WorkerType].filter(Boolean).join(" "), date: r.PostedDate,
      html: [r.ExternalResponsibilitiesStr, r.ShortDescriptionStr].filter(Boolean).join("<p></p>"),
      url: `https://${hote}/hcmUI/CandidateExperience/${langue}/sites/${site}/job/${r.Id}`,
      detail: async () => {
        const d = await json(`${api}/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id=%22${r.Id}%22,siteNumber=${site}`);
        const x = d.items?.[0] ?? {};
        return { html: [x.ExternalDescriptionStr, x.ExternalResponsibilitiesStr, x.ExternalQualificationsStr].filter(Boolean).join("<p></p>") || undefined };
      },
    }));
  },

  // Avature (« …/SearchJobs/ » : Siemens, Baker McKenzie). La liste
  // filtrée sur la Suisse se lit page par page (« folderOffset »), la page de
  // chaque offre donne le titre (og:title), le lieu et le texte. Le lien
  // publié est cette page.
  async avature({ liste, pas = 6 }) {
    const ids = new Map();
    const origine = new URL(liste).origin;
    for (let o = 0; o < 600; o += pas) {
      const html = await (await lireUrl(`${liste}${liste.includes("?") ? "&" : "?"}folderOffset=${o}`)).text();
      const avant = ids.size;
      for (const m of html.matchAll(/((?:https?:\/\/[^"'\s]+?|%2F[^"'\s&]*?|\/[^"'\s]*?)JobDetail(?:\/|%2F)(?:[^"'\s/%]+(?:\/|%2F))?(\d{4,}))/g)) {
        if (!ids.has(m[2])) ids.set(m[2], `${origine}${new URL(liste).pathname.replace(/SearchJobs\/?.*$/, "")}JobDetail/${m[2]}`);
      }
      if (ids.size === avant) break;
      await pause(300);
    }
    return [...ids.entries()].map(([ref, url]) => ({
      ref, titre: ref, url,
      detail: async () => {
        const page = await (await lireUrl(url)).text();
        const valeur = cls => (page.split(`article__content__view__field ${cls}`)[1] ?? "").split(/<div class="article__content__view__field[ "]/)[0];
        const titre = entites(page.match(/og:title" content="([^"]*)"/)?.[1] ?? "");
        const lieux = [...valeur("tf_locations").matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(m => propreHtml(m[1]));
        const suisse = lieux.find(l => /switzerland|schweiz|suisse/i.test(l));
        if (!titre) return { suisse: false };
        // Texte : le champ « tf_replaceFieldVideoTokens » (Siemens), sinon le
        // plus long des champs de la page (Baker McKenzie, champs sans nom).
        const champs = page.split(/<div class="article__content__view__field__value">/).slice(1).map(b => b.split(/<div class="article__content__view__field[ "]/)[0]);
        const texteOffre = valeur("tf_replaceFieldVideoTokens") || champs.sort((x, y) => propreHtml(y).length - propreHtml(x).length)[0] || "";
        return {
          titre, html: texteOffre.replace(/^[\s\S]*?article__content__view__field__value">/, ""),
          lieu: suisse?.split(/\s+-\s+/)[0], suisse: !lieux.length || Boolean(suisse),
        };
      },
    }));
  },

  // Solique (« live.solique.ch/<client>/ ») : les données publiques de la
  // page carrière, en JSON. `office` : ne garder qu'un service (la police
  // cantonale zurichoise, « OFF103 », dans les offres du canton).
  async solique({ client, langue = "de", office }) {
    const brut = (await (await lireUrl(`https://live.solique.ch/${client}/${langue}/api/v1/data/`)).text()).replace(/^﻿/, "");
    const d = JSON.parse(brut);
    return (d.jobs ?? []).filter(j => !office || j.office?.id === office).map(j => ({
      ref: j.title?.id, titre: j.title?.value, lieu: j.location?.value,
      contrat: [j.position?.value, j.from?.value && j.to?.value ? `${j.from.value}-${j.to.value}%` : ""].filter(Boolean).join(" "),
      date: j.dateModified2, html: j.htmlContent ?? "",
      url: new URL(j.link, "https://live.solique.ch").href,
    }));
  },

  // Solique, export « data.json » que la page d'offres du client charge
  // elle-même (Galenica : Amavita, Sun Store, Coop Vitality…). Une offre y
  // figure dans chaque langue publiée : on garde le français, sinon
  // l'allemand, sinon l'italien. Le lien est la page publique de l'offre.
  async soliqueflux({ flux }) {
    const brut = (await (await lireUrl(flux)).text()).replace(/^﻿/, "");
    const parId = new Map();
    const ordre = { fr: 0, de: 1, it: 2, en: 3 };
    for (const j of JSON.parse(brut)) {
      if (!j.publication || !j.textblocks?.jobtitle) continue;
      const id = String(j.publication.externalid ?? j.id).replace(/[a-z]{2}$/i, "");
      const ex = parId.get(id);
      if (!ex || (ordre[j.lang] ?? 9) < (ordre[ex.lang] ?? 9)) parId.set(id, j);
    }
    return [...parId].map(([id, j]) => {
      const t = j.textblocks;
      const lieu = (t.location ?? "").split(",")[0].replace(/^\d{4}\s+/, "").trim();
      const de = Number(t.workloadfrom), a = Number(t.workloadto);
      return {
        ref: id, titre: t.jobtitle, lieu: lieu || undefined, contrat: t.employmenttype,
        taux: Math.min(de, a) >= 10 && Math.max(de, a) <= 100 ? [Math.min(de, a), Math.max(de, a)] : undefined,
        date: j.publication.start,
        html: [t.tasks && `<h3>${t.taskstitle ?? ""}</h3>${t.tasks}`, t.profile && `<h3>${t.profiletitle ?? ""}</h3>${t.profile}`].filter(Boolean).join("\n"),
        url: t.publicationurl,
      };
    }).filter(o => o.url);
  },

  // Solique, microsite « live.solique.ch/{client}/ » (Kantonsspital
  // Winterthur) : liste publique en JSON, texte lu sur la page de l'offre.
  // Pas de lieu dans la liste : la ville de la fiche le remplace.
  // Planzer : la liste donne le numéro postal (« 6934 ») et le taux en texte
  // (« 80-100% ») ; la ville est lue sur la page, à côté de ce numéro.
  async soliquejson({ client }) {
    const d = await json(`https://live.solique.ch/${client}/api/json/`);
    return (d?.jobs ?? []).filter(j => j.jobtitle && j.deepLink).map(j => {
      const texteTaux = String(j.workload ?? "").match(/(\d{1,3})\s*%?\s*(?:-|–|bis|à)\s*(\d{1,3})\s*%|(\d{1,3})\s*%/);
      const de = Number(j["workload-from-num"] ?? texteTaux?.[1] ?? texteTaux?.[3]), a = Number(j["workload-to-num"] ?? texteTaux?.[2] ?? texteTaux?.[3]);
      const npa = /^\d{4}$/.test(String(j.location ?? "")) ? String(j.location) : null;
      return {
        ref: String(j.externalId ?? j.sPublicationId), titre: j.jobtitle,
        taux: Math.min(de, a) >= 10 && Math.max(de, a) <= 100 ? [Math.min(de, a), Math.max(de, a)] : undefined,
        date: j.startDate, url: j.deepLink,
        detail: async () => {
          const page = (await (await lireUrl(j.deepLink)).text()).replace(/<(script|style|nav|header|footer|form|noscript|svg)[\s\S]*?<\/\1>/gi, "");
          const corps = ((page.match(/<main[\s\S]*?<\/main>/i) ?? page.match(/<body[\s\S]*?<\/body>/i) ?? [])[0] ?? "").replace(/<h1[\s\S]*?<\/h1>/i, "");
          const lignes = entites(corps.replace(/<[^>]+>/g, "\n")).split("\n").map(l => l.trim());
          const lieu = npa ? lignes.map(l => l.match(new RegExp(`^${npa}\\s+(.{2,40})$`))?.[1]).find(Boolean) : undefined;
          return { html: propreHtml(corps).length > 200 ? corps : "", lieu: lieu || undefined };
        },
      };
    });
  },

  // BeeSite (portail du groupe Lufthansa : SWISS, Edelweiss). Interface de
  // recherche publique du portail, filtrée sur les sociétés du groupe
  // (`organisations`) ; on ne garde que la Suisse. Le texte vient du bloc
  // JobPosting de la page de l'offre, qui est aussi le lien publié.
  async beesite({ api, organisations }) {
    const donnees = { LanguageCode: "DE", SearchParameters: { FirstItem: 1, CountItem: 2000, MatchedObjectDescriptor: ["ID", "PositionTitle", "PositionURI", "PositionLocation.CountryName", "PositionLocation.CityName", "PublicationStartDate", "PositionSchedule.Name"] }, SearchCriteria: [{ CriterionName: "ParentOrganization", CriterionValue: organisations.map(String) }] };
    const d = await json(`${api}/search/?data=${encodeURIComponent(JSON.stringify(donnees))}`);
    return (d.SearchResult?.SearchResultItems ?? []).map(i => i.MatchedObjectDescriptor)
      .filter(o => (o.PositionLocation ?? []).some(l => /^(schweiz|suisse|switzerland)$/i.test(l.CountryName ?? "")))
      .map(o => ({
        ref: o.ID, titre: o.PositionTitle, lieu: (o.PositionLocation ?? []).find(l => /^(schweiz|suisse|switzerland)$/i.test(l.CountryName ?? ""))?.CityName,
        contrat: (o.PositionSchedule ?? []).map(x => x.Name).join(" "), date: o.PublicationStartDate, url: o.PositionURI,
        detail: async () => {
          const page = await (await lireUrl(o.PositionURI)).text();
          for (const m of page.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
            let x; try { x = JSON.parse(m[1].trim()); } catch { continue; }
            const jp = [].concat(x, x?.["@graph"] ?? []).flat().find(y => y && [].concat(y["@type"]).includes("JobPosting"));
            if (jp) return { html: entites([jp.responsibilities, jp.description].filter(Boolean).join("<p></p>")) || undefined }; // HTML échappé (« &lt;p&gt; ») dans le flux
          }
          return {};
        },
      }));
  },

  // Cockpit CMS (Assura) : la collection publique d'annonces que la page
  // carrière de l'employeur affiche. Seules les annonces actives et dans leur
  // période de publication. Le lien est la page de l'annonce chez l'employeur
  // (`lien` : adresse avec « {slug} »).
  async cockpit({ api, collection, lien }) {
    const d = await json(`${api}/api/collections/get/${collection}`, { method: "POST", body: "{}" });
    const jour = new Date().toISOString().slice(0, 10);
    return (d.entries ?? [])
      .filter(e => e.active && e.slug && (!e.publishStartDate || e.publishStartDate <= jour) && (!e.publishEndDate || e.publishEndDate >= jour))
      .map(e => ({
        ref: e._id, titre: e.title, lieu: [].concat(e.locations ?? [])[0],
        taux: Number(e.rate_min) && Number(e.rate_max) ? [Number(e.rate_min), Number(e.rate_max)] : undefined,
        contrat: [e.type, e.duration].filter(Boolean).join(" "), date: e.publishStartDate,
        // Texte en Markdown : paragraphes et listes rendus en HTML simple.
        html: String(e.description ?? "").split(/\n{2,}/).map(p => `<p>${p.replace(/^[-*]\s+/gm, "• ").replace(/\n/g, " ")}</p>`).join(""),
        url: lien.replace("{slug}", e.slug),
      }));
  },

  // Abacus (« jobportal.abaservices.ch ») : liste publique des annonces d'un
  // portail. Le lien publié est la page de l'annonce sur le portail Abacus,
  // jamais le formulaire de candidature. Les annonces modèles (« Aufgabe 1 »)
  // sont écartées.
  async abacus({ portail }) {
    const liste = await json(`https://api.jobportal.abaservices.ch/api/extern/v1/job-portal/${portail}/publications`);
    const jour = new Date().toISOString().slice(0, 10);
    const t = v => entites(String(v ?? ""));
    return (Array.isArray(liste) ? liste : [])
      .filter(j => j.PublicationUrlAbacusJobPortal && !/Aufgabe 1|Lorem ipsum/i.test(t(j.Tasks)) && (!j.PublicationEndDate || String(j.PublicationEndDate).slice(0, 10) >= jour))
      .filter(j => !j.PlaceOfWorkCountry || /^(CH|CHE|schweiz|suisse|switzerland|svizzera)$/i.test(j.PlaceOfWorkCountry))
      .map(j => ({
        ref: j.PublicationId ?? j.JobId, titre: j.JobTitle || j.PositionTitle, lieu: j.PlaceOfWorkCity || j.CompanyCity,
        contrat: [j.PositionLevelOfEmployment, j.lhrfielm_xxx_employment_type].filter(Boolean).join(" "),
        date: j.PublicationStartDate || j.PositionValidFrom,
        html: [j.Tasks, j.Introduction, j.Requirements, j.Benefits].map(t).filter(Boolean).join("<p></p>"),
        url: j.PublicationUrlAbacusJobPortal,
      }));
  },

  // JohdiSuite (widget carrière de Romande Energie, Cogestim) : liste
  // publique du widget, puis le détail de chaque annonce (texte). Le lien est
  // la page carrière de l'employeur ouverte sur l'annonce (`page`).
  async johdi({ flux, page, langue = "fr" }) {
    const liste = await json(`${flux}/publicationFlows/web/offers/${langue}`);
    return (Array.isArray(liste) ? liste : []).map(o => ({
      ref: o.id, titre: o.title, lieu: o.city || o.work_place, contrat: o.contract_type, date: o.publication_date,
      taux: o.activity_from && o.activity_to ? [Number(o.activity_from), Number(o.activity_to)] : undefined,
      html: o.introduction ?? "", url: `${page}#/offer/${o.id}/${o.slug}`,
      detail: async () => {
        const d = await json(`${flux}/publicationFlows/web/offer/${o.id}/${langue}`);
        return { html: [d.description, d.introduction].filter(Boolean).join("<p></p>") || undefined };
      },
    }));
  },

  // Ville de Lausanne : la recherche publique de sa page d'offres. Seuls les
  // champs de l'annonce publiée sont repris (titre, missions, profil, taux,
  // lieu) ; les champs internes (rédacteurs, commentaires) sont ignorés.
  async lausanne({ api, lien }) {
    const d = await json(api);
    const ligne = v => String(v ?? "").split("$").map(x => x.trim()).filter(Boolean);
    return (d.hits?.hits ?? []).map(h => h._source).filter(x => x && !Number(x.deleted)).map(x => ({
      ref: x.id, titre: x.title ? x.title.charAt(0).toUpperCase() + x.title.slice(1) : x.title,
      lieu: x.ville || "Lausanne", taux: Number(x.ratio_min) && Number(x.ratio_max) ? [Number(x.ratio_min), Number(x.ratio_max)] : undefined,
      contrat: Number(x.cdd) ? "CDD" : "CDI", date: x.pub_date ? new Date(Number(x.pub_date) * 1000).toISOString() : undefined,
      html: [ligne(x.mission), ligne(x.profile)].map(l => l.length ? `<ul>${l.map(y => `<li>${y}</li>`).join("")}</ul>` : "").join(""),
      url: lien.replace("{id}", x.id),
    }));
  },

  async prospective({ medium, attribut, garder, exclure, cantons, attributPays, hote = "ohws.prospective.ch" }) {
    // `hote` : certains careercenters servent le même flux sur leur propre
    // domaine (jobs.bern.ch), l'adresse générique ne le connaît pas.
    // La liste est lue deux fois et fusionnée. Son ordre bouge pendant la
    // lecture (Coop : 1841 puis 1847 offres à une minute d'écart) : d'une page
    // à l'autre, quelques offres glissaient entre deux pages, étaient fermées
    // à tort puis rouvertes la nuit suivante.
    const parId = new Map();
    for (let passe = 0; passe < 2; passe++) {
      let lues = 0;
      for (let offset = 0; offset < 5000; offset += 100) {
        const page = await json(`https://${hote}/public/v1/medium/${medium}/jobs?lang=fr&offset=${offset}&limit=100`);
        for (const j of page.jobs ?? []) parId.set(j.id, j);
        lues += (page.jobs ?? []).length;
        if ((page.jobs ?? []).length < 100 || lues >= page.total) break;
        await pause(300);
      }
    }
    const jobs = [...parId.values()];
    // `attribut` terminé par « * » : toutes les clés qui commencent ainsi
    // (jobs.admin.ch range l'office sous « verwaltungseinheit_1083583 », une
    // clé qui change d'un département à l'autre).
    const societes = j => !attribut ? [] : attribut.endsWith("*")
      ? Object.entries(j.attributes ?? {}).filter(([k]) => k.startsWith(attribut.slice(0, -1))).flatMap(([, v]) => v)
      : j.attributes?.[attribut] ?? [];
    return jobs
      .filter(j => !garder || societes(j).some(s => garder.includes(s)))
      .filter(j => !exclure || !societes(j).some(s => exclure.includes(s)))
      // Pays donné : il doit être la Suisse. Pays absent : accepté pour une
      // entreprise présente seulement en Suisse, sinon la ville doit être suisse.
      .filter(j => {
        if (attributPays) return (j.attributes?.[attributPays] ?? []).some(p => /^(suisse|schweiz|switzerland|svizzera)$/i.test(p));
        const z = j.szas ?? {};
        const pays = z["sza_location.country"];
        if (pays) return /schweiz|suisse|switzerland|svizzera/i.test(pays);
        return cantons || SUISSE.test(z["sza_location.city"] ?? z["sza_workplace.city"] ?? "");
      })
      // Journée découverte, stage d'essai : pas des offres d'emploi.
      // Le titre ne le dit pas toujours (« Detailhandelsfachfrau:mann » chez
      // Coop) : on regarde aussi les filtres de l'offre.
      .filter(j => !/schnupper|journée (découverte|d.essai)|stage d.orientation|giornata|stage d.observation/i.test(
        [j.szas?.sza_title || j.title, ...Object.values(j.attributes ?? {}).flat()].join(" | ").replace(/keine schnupperlehre/gi, "")))
      .map(j => {
        const z = j.szas ?? {};
        const min = Number(z["sza_pensum.min"]), max = Number(z["sza_pensum.max"]);
        return {
          ref: j.id, titre: z.sza_title || j.title, lieu: z["sza_location.city"] || z["sza_workplace.city"] || (attributPays ? null : (j.attributes?.["20"] ?? [])[0]),
          // Type de contrat et filtres de l'offre : chez Coop, « Apprentissage »
          // ou « Lehrstelle » n'apparaissent que dans les filtres.
          contrat: [z.sza_employment_type, ...Object.values(j.attributes ?? {}).flat()].filter(v => v && !/keine (lehrstelle|schnupperlehre)/i.test(v)).join(" "), date: j.start_date,
          // La rubrique « tâches » est l'aperçu idéal ; à défaut, la description courte.
          html: z.sza_tasks || z.sza_short_description || z.sza_introduction || "",
          url: j.links?.directlink ?? z.sza_apply_link,
          taux: min >= 10 && max <= 100 && max >= min ? [min, max] : undefined,
        };
      });
  },

  // Umantis (Abacus) : la page publique /Jobs/All liste toutes les offres,
  // avec des champs étiquetés (lieu, taux, type de contrat). Le détail d'une
  // offre est souvent repris sur le site du client, différent d'un client à
  // l'autre : on n'y lit que le bloc « JobPosting » quand il existe.
  //
  // Deux mises en page selon le client : liste à champs étiquetés
  // (« Art : unbefristet ») ou ligne à segments séparés par « | »
  // (« Befristung: Unbefristet | Basel »). La liste est paginée (10 par page).
  // `garder` : pour un compte partagé (Tschuggen Collection), le nom de la
  // société en tête de ligne qui désigne l'entreprise.
  //
  // `siteClient` : chez certains clients (Atupri, Energie 360°), l'offre
  // Umantis renvoie vers la page générale de leur site. Leur page carrière a
  // une page par offre, au même numéro (« …-1119 », « /1001-… ») : on y mène
  // directement, et l'aperçu est lu sur cette page. Sans page à ce numéro,
  // l'offre n'est pas publiée (un lien doit ouvrir l'offre elle-même).
  // `succursales` : compte dont la liste ne donne que la succursale
  // (« CAMION TRANSPORT Léman ») ; la ville se lit dans « Einsatzort », sinon
  // dans le nom de la succursale (table de correspondance pour les noms qui
  // ne sont pas des villes), sinon dans le texte de l'offre.
  async umantis({ base, cantons, garder, siteClient, succursales }) {
    const propre = s => entites((s ?? "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    const pagesClient = new Map();
    if (siteClient) {
      const h = await (await lireUrl(siteClient)).text();
      // Tous les nombres de l'adresse, pas le premier : dans
      // « /arbeiten-bei-energie-360/jobs/1001-technikerin/ », c'est 1001.
      for (const m of h.matchAll(/href="([^"#]+)"/g)) {
        for (const n of m[1].matchAll(/(?<=^|[-/])(\d{3,6})(?=[-/]|\/?$)/g)) {
          if (!pagesClient.has(n[1])) pagesClient.set(n[1], new URL(entites(m[1]), siteClient).href);
        }
      }
    }
    let html = await (await lireUrl(`${base}/Jobs/All`)).text();
    const pages = [html];
    // Page suivante : lien « ?tc…=p2 » dans la page, ou, dans la nouvelle
    // navigation, construit à partir du tableau et de son jeton de recherche.
    const vus = new Set();
    for (let p = 2; p <= 40; p++) {
      let suite = html.match(new RegExp(`href="(\\?tc\\d+=p${p}[^"]*)"`))?.[1];
      if (!suite) {
        const table = html.match(/connectortable_(\d+)/)?.[1];
        const jeton = html.match(/search_token(?:&quot;|")\s*:\s*(?:&quot;|")(\d+)/)?.[1];
        const total = Number(html.match(/(\d+)\s*(?:Treffer|résultats|results|Stellen|offres)/i)?.[1] ?? 0);
        if (!table || !jeton || (total && (p - 1) * 10 >= total)) break;
        suite = `?tc${table}=p${p}&_search_token${table}=${jeton}`;
      }
      await pause(400);
      html = await (await lireUrl(`${base}/Jobs/All${entites(suite).replace(/#.*$/, "")}`)).text();
      // Page déjà vue (la navigation renvoie la dernière page) : fin.
      const premier = html.match(/\/Vacancies\/(\d+)\/Description/)?.[1];
      if (!premier || vus.has(premier)) break;
      vus.add(premier);
      pages.push(html);
    }
    const lignes = pages.flatMap(h => h.split(/<tr class="(?:table-as-list__contentrow|tableaslist_contentrow)/).slice(1));
    const offres = [];
    for (const l of lignes) {
      const lien = l.match(/href="(\/Vacancies\/(\d+)\/Description\/\d+)"[^>]*>([\s\S]*?)<\/a>/);
      if (!lien) continue;
      const champs = {};
      // Mise en page 1 : étiquette + valeur.
      for (const m of l.matchAll(/id="column_label_\d+">([^<]*)<\/span>[\s\S]*?<span class="column-value"[^>]*>([\s\S]*?)<\/span>/g)) {
        champs[propre(m[1]).toLowerCase()] = propre(m[2]);
      }
      // Mise en page 2 : segments « | Étiquette: valeur » ou « | valeur ».
      const segments = [...l.matchAll(/<span class="tableaslist_(?:text|subtitle)[^"]*">([\s\S]*?)<\/span>/g)].map(m => propre(m[1]).replace(/^\|\s*/, "")).filter(Boolean);
      const societe = segments[0] ?? propre(l.match(/aria-label="([^"]+)"[^>]*>\s*<span class="visually-hidden"/)?.[1]);
      const libres = [];
      for (const s of segments.slice(1)) {
        if (/Jetzt bewerben|Postuler|Apply|online seit|en ligne depuis/i.test(s) || s === propre(lien[3])) continue;
        // « Étiquette: valeur » : deux-points suivis d'une espace, sinon
        // « Produktmanager:in » serait pris pour une étiquette.
        const kv = s.match(/^([^:]{2,30}):\s+(.+)$/);
        if (kv) champs[kv[1].toLowerCase()] = kv[2]; else libres.push(s);
      }
      const valeur = re => Object.entries(champs).find(([k]) => re.test(k))?.[1];
      // Lieu non étiqueté : le segment libre qui ressemble à une ville.
      if (!valeur(/ort|lieu|location|standort|luogo/)) {
        // Seulement une ville reconnue : un segment comme « Banking » n'est pas un lieu.
        const ville = libres.find(s => s.length < 40 && s !== societe && (SUISSE.test(s) || lieuEnSuisse(s)));
        if (ville) champs.ort = ville;
      }
      // Compte partagé : seulement les offres de la société (ou de la station) voulue.
      if (garder && !garder.some(g => [societe ?? "", ...Object.values(champs)].some(v => v.toLowerCase().includes(g.toLowerCase())))) continue;
      let lieuListe = valeur(/^(arbeits)?ort$|^ort|lieu|location|standort|arbeitsort|luogo/);
      if (succursales && !lieuListe) lieuListe = villeLibre(valeur(/einsatzort|lieu de travail/))
        ?? villeSuccursale(societe, succursales.table ?? {}, succursales.prefixe);
      const listeSuisse = Boolean(lieuListe && (lieuEnSuisse(lieuListe) || SUISSE.test(lieuListe)));
      const pensum = valeur(/pensum|taux|beschäftigung|arbeitspensum|grado/);
      const n = [...(pensum ?? "").matchAll(/\d{2,3}/g)].map(x => Number(x[0])).filter(x => x >= 10 && x <= 100);
      offres.push({
        ref: lien[2], titre: entites(lien[3].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim(),
        lieu: lieuListe, societe,
        contrat: valeur(/^art$|anstellung|contrat|vertrag|type|befrist/),
        taux: n.length ? [Math.min(...n), Math.max(...n)] : undefined,
        url: siteClient ? pagesClient.get(lien[2]) : `${base}${lien[1]}`,
        detail: async () => {
          const adresse = siteClient ? pagesClient.get(lien[2]) : `${base}${lien[1]}`;
          const page = await (await lireUrl(adresse)).text();
          // Page de l'offre sur le site du client : son contenu principal.
          if (siteClient) {
            const corps = page.replace(/<(script|style|nav|header|footer|aside)[\s\S]*?<\/\1>/gi, "");
            const debut = corps.search(/<h1[\s>]/i);
            return { html: (debut >= 0 ? corps.slice(debut) : corps).replace(/<h1[\s\S]*?<\/h1>/i, "") };
          }
          for (const m of page.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
            try {
              const o = JSON.parse(m[1]);
              if (o["@type"] === "JobPosting") return { html: o.description ?? "", date: o.datePosted };
            } catch { /* bloc illisible : on passe */ }
          }
          // Page restée chez Umantis : on lit son contenu (les règles d'aperçu
          // y trouvent la rubrique des tâches). Redirigée vers le site du
          // client, sa mise en page est inconnue : pas d'aperçu.
          // (Les pages Umantis portent souvent la marque du client, sans le mot
          // « umantis » : c'est le lien vers l'offre qui les reconnaît.)
          if (!/\/Vacancies\//.test(page)) return { html: "" };
          const corps = page.replace(/<(script|style|nav|header|footer)[\s\S]*?<\/\1>/gi, "");
          const debut = corps.search(/<h1[\s>]/i);
          const contenu = debut >= 0 ? corps.slice(debut) : corps;
          // Lieu écrit sur la page : « Arbeitsort: Bern », « Lieu de travail : Genève ».
          let lieu = texte(contenu).map(l => l.match(/^(?:arbeitsort|standort|einsatzort|lieu de travail|lieu|workplace|location|place of work|luogo di lavoro)\s*:\s*(.{2,60})$/i)?.[1]).find(Boolean);
          // Succursales : le lieu de la liste prime ; sinon « …, Lieu de travail:
          // Jumbo Bulle et … », écrit en cours de ligne dans l'annonce.
          if (succursales) lieu = lieuListe ?? villeLibre(texte(contenu).join(" ").match(/(?:einsatzort|lieu de travail|arbeitsort)\s*:\s*([^|]{2,80})/i)?.[1]) ?? undefined;
          // Entreprise internationale sans lieu dans la liste : c'est la page
          // qui tranche ; sans lieu suisse reconnu, l'offre est écartée.
          const suisse = cantons || listeSuisse ? undefined : Boolean(lieu && (lieuEnSuisse(lieu) || SUISSE.test(lieu)));
          return { html: contenu.replace(/<h1[\s\S]*?<\/h1>/i, ""), ...(lieu ? { lieu } : {}), ...(suisse === false ? { suisse } : {}) };
        },
      });
    }
    // Entreprise présente seulement en Suisse : toutes ses offres. Sinon, une
    // offre au lieu étranger est écartée ici ; sans lieu, la page tranchera.
    return offres
      // Pas de page propre à l'offre chez le client : pas de lien direct, pas de publication.
      .filter(o => o.url)
      .filter(o => cantons || !o.lieu || lieuEnSuisse(o.lieu) || SUISSE.test(o.lieu));
  },

  // Refline (outil suisse) : la liste publique du compte, puis, pour chaque
  // offre, son bloc « JobPosting » (lieu exact, type de contrat, texte).
  // `exiger` : pour un compte partagé (le canton de Lucerne publie toutes ses
  // administrations), un motif que l'employeur ou le texte doit contenir.
  async refline({ compte, exiger, hote = "apply.refline.ch" }) {
    const motif = exiger ? new RegExp(exiger, "i") : null;
    const html = await (await lireUrl(`https://${hote}/${compte}/search.html?form.buttons.listAll=1&lang=fr`)).text();
    const liens = [...new Set([...html.matchAll(new RegExp(`/${compte}/(\\d+)/pub/(\\d+)/index\\.html`, "g"))].map(m => m[0]))];
    return liens.map(chemin => {
      const ref = chemin.split("/")[2];
      // Titre lu dans la liste (le lien qui pointe vers l'offre).
      const titre = propreHtml(html.match(new RegExp(`href="[^"]*${chemin.replace(/[.]/g, "\\.")}"[^>]*>([\\s\\S]*?)</a>`))?.[1] ?? "");
      return {
        ref, titre: titre || ref, url: `https://apply.refline.ch${chemin}`,
        detail: async () => {
          const page = await (await lireUrl(`https://apply.refline.ch${chemin}`)).text();
          for (const m of page.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
            let o; try { o = JSON.parse(m[1]); } catch { continue; }
            if (o["@type"] !== "JobPosting") continue;
            const a = o.jobLocation?.address ?? (Array.isArray(o.jobLocation) ? o.jobLocation[0]?.address : undefined) ?? {};
            // Offre d'une autre administration du même compte : écartée.
            if (motif && !motif.test(`${o.hiringOrganization?.name ?? ""} ${o.title ?? ""} ${o.description ?? ""}`)) return { suisse: false };
            return {
              titre: o.title, html: o.description ?? "", date: o.datePosted,
              contrat: [].concat(o.employmentType ?? []).join(" "),
              lieu: a.addressLocality,
              suisse: !a.addressCountry || /^(CH|CHE|switzerland|schweiz|suisse)$/i.test(a.addressCountry),
            };
          }
          return { html: "" };
        },
      };
    });
  },

  // rexx : portail carrière de l'entreprise (jobs.<entreprise>.ch). La page de
  // liste renvoie vers des offres « …-j908.html », chacune avec son bloc
  // JobPosting, dont la rubrique « responsibilities » (les tâches).
  // `employeur` : pour un portail de groupe (Frutiger), le motif du nom de
  // l'employeur à garder.
  // `liste` : une adresse ou plusieurs (chaque langue du portail ne liste
  // que ses propres offres : jobs.frutiger.com/fr en a 11, /de 25).
  async rexx({ liste, employeur }) {
    const motif = employeur ? new RegExp(employeur, "i") : null;
    // Lien et texte du lien (le titre), une entrée par offre (par numéro).
    const titres = new Map();
    for (const adresse of [].concat(liste)) {
      const html = await (await lireUrl(adresse)).text();
      const origine = new URL(adresse).origin;
      for (const m of html.matchAll(/<a[^>]*href="([^"]*-j(\d+)\.html)[^"]*"[^>]*>([\s\S]*?)<\/a>/g)) {
        const url = new URL(m[1], adresse).href.replace(/\?.*$/, "");
        const t = propreHtml(m[3]);
        if (!url.startsWith(origine)) continue;
        const prec = titres.get(m[2]);
        if (!prec || t.length > prec.titre.length) titres.set(m[2], { url, titre: t });
      }
      await pause(300);
    }
    return [...titres.entries()].map(([ref, { url, titre }]) => ({
      ref, titre: titre || url.split("/").pop().replace(/-[a-z]{2}-j\d+\.html$/, "").replace(/-/g, " "), url,
      detail: async () => {
        const page = await (await lireUrl(url)).text();
        for (const m of page.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
          let o; try { o = [].concat(JSON.parse(m[1])).find(x => x?.["@type"] === "JobPosting"); } catch { continue; }
          if (!o) continue;
          if (motif && !motif.test(o.hiringOrganization?.name ?? "")) return { suisse: false };
          const lieux = [].concat(o.jobLocation ?? []).map(l => l?.address ?? {});
          const a = lieux.find(x => /^(CH|CHE|switzerland|schweiz|suisse)$/i.test(x.addressCountry ?? "")) ?? lieux[0] ?? {};
          return {
            titre: o.title, date: o.datePosted, contrat: [].concat(o.employmentType ?? []).join(" "),
            // Les tâches d'abord : c'est l'aperçu voulu ; à défaut, la description.
            // Puis la description : quand la rubrique des tâches ne contient
            // que des avantages (apprentissages AMAG), l'aperçu passe au texte.
            html: [o.responsibilities, o.description].filter(Boolean).join("<p></p>"),
            lieu: a.addressLocality,
            suisse: !a.addressCountry || /^(CH|CHE|switzerland|schweiz|suisse)$/i.test(a.addressCountry),
          };
        }
        return { suisse: false }; // page sans offre lisible : on ne publie rien plutôt qu'un titre vide
      },
    }));
  },

  // Softgarden : flux public jobs.feed.json (offres complètes au format
  // JobPosting, lien direct vers chaque offre). `employeur` : pour un compte
  // partagé (K2 Sports et Völkl), le motif du nom de l'employeur.
  async softgarden({ compte, employeur }) {
    const motif = employeur ? new RegExp(employeur, "i") : null;
    const flux = await json(`https://${compte}.career.softgarden.de/jobs.feed.json`);
    return (flux.dataFeedElement ?? []).map(e => e.item ?? e)
      .filter(o => o?.["@type"] === "JobPosting")
      .filter(o => !motif || motif.test(`${o.hiringOrganization?.name ?? ""} ${o.identifier?.name ?? ""}`))
      .map(o => ({ o, a: [].concat(o.jobLocation ?? []).map(l => l?.address ?? {}).find(x => /^(CH|CHE|schweiz|switzerland|suisse|svizzera)$/i.test(x.addressCountry ?? "")) }))
      .filter(({ a }) => a)
      .map(({ o, a }) => ({
        ref: o.identifier?.value ?? o.url, titre: o.title, lieu: a.addressLocality,
        contrat: [].concat(o.employmentType ?? []).join(" "), date: o.datePosted,
        // Softgarden a retiré `url` de son flux (décembre 2026) : la page de
        // l'offre n'est plus donnée que par `@id`, suivie de « #jobposting ».
        html: o.description ?? "", url: o.url ?? (o["@id"] ? String(o["@id"]).replace(/#.*$/, "") : undefined),
      }));
  },

  // Site carrière « maison » qui publie ses offres au format JobPosting (le
  // format lu par Google). On lit la page carrière, on suit les liens qui
  // mènent à des offres (`motif` : le chemin de ces liens), et chaque page
  // d'offre donne son bloc JobPosting. Le lien publié est la page de l'offre.
  async jsonld({ liste, motif, pageSimple, sauf, horsSite, parOffset, exiger, filtreTitre, motifRequete }) {
    const re = new RegExp(motif ?? "job|stelle|offre|emploi|vacanc|position|poste|annonce|ausschreibung|lavoro", "i");
    const offres = new Map();
    // Type d'engagement donné par la liste JSON (« employment_type » → « Festanstellung »).
    const contratsListe = new Map();
    // Les pages suivantes de la liste (« ?page=2 », « &page=3 »…) sont lues
    // aussi : jobs.migros.ch n'en montre que 32 par page, et Denner en a 249.
    // Sans elles, on ne voyait qu'un échantillon qui changeait d'une nuit à
    // l'autre : la moitié des offres paraissaient fermées puis rouvertes.
    const aLire = [].concat(liste);
    const vues = new Set(aLire);
    for (let i = 0; i < aLire.length && i < 40; i++) {
      const adresse = aLire[i];
      const tailleAvant = offres.size;
      const html = await lirePagePartagee(adresse);
      const origine = new URL(adresse).origin;
      const chemin = new URL(adresse).pathname;
      for (const m of html.matchAll(/href="([^"#]+)"/g)) {
        let u; try { u = new URL(entites(m[1]), adresse); } catch { continue; }
        if (u.origin === origine && u.pathname === chemin && /^\d+$/.test(u.searchParams.get("page") ?? "") && !vues.has(u.href)) { vues.add(u.href); aLire.push(u.href); }
      }
      for (const m of html.matchAll(/<a[^>]*href="([^"#]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
        // Identifiant de session (« ;jsessionid=… ») retiré : il change à chaque
        // visite, l'offre aurait paru nouvelle chaque nuit et le lien expirerait.
        let url; try { url = new URL(entites(m[1]).replace(/;jsessionid=[^?#/]*/i, ""), adresse).href; } catch { continue; }
        // `horsSite` : la liste est servie ailleurs que les offres (careercenter
        // Prospective du canton de Berne, offres sur jobs.apps.be.ch).
        if ((!horsSite && !url.startsWith(origine)) || url === adresse || !re.test(motifRequete ? new URL(url).pathname + new URL(url).search : new URL(url).pathname)) continue;
        // `motifRequete` : offres désignées dans la requête (« ?page=advertisement_display&id=… »,
        // portail de Nagra, SPG, Graduate Institute).
        if (/\.(pdf|jpg|png|svg)$|login|register|alert|abo|newsletter|initiativ|spontan|datenschutz|privacy|cookie/i.test(url)) continue;
        const titre = propreHtml(m[2]);
        // `filtreTitre` : seuls les liens dont le texte a l'air d'un intitulé de
        // poste (taux, « (m/w/d) », « H/F », CFC…) ; les pages voisines
        // (conditions d'engagement, processus) sont ignorées.
        if (filtreTitre && !TITRE_POSTE.test(titre)) continue;
        if (!offres.has(url) || titre.length > offres.get(url).length) offres.set(url, titre);
      }
      // Liste au format JSON (Amstein + Walthert : « …/offene-stellen/json/ ») :
      // chaque objet porteur d'un « title » et d'un « url » est une offre.
      if (/^\s*[[{]/.test(html)) {
        const parcourir = v => {
          if (Array.isArray(v)) return v.forEach(parcourir);
          if (!v || typeof v !== "object") return;
          if (typeof v.title === "string" && typeof v.url === "string") {
            let url; try { url = new URL(v.url, adresse).href; } catch { return; }
            if (re.test(new URL(url).pathname)) offres.set(url, propreHtml(v.title));
          }
          Object.values(v).forEach(parcourir);
        };
        let racine = null; try { racine = JSON.parse(html); } catch { /* pas du JSON */ }
        if (racine) {
          // Filtres de la liste : [["permanent", "Festanstellung"]], et chaque
          // offre renvoie à sa ligne par un numéro (1 = la première).
          const types = racine.filters?.employment_type;
          const avant = new Set(offres.keys());
          parcourir(racine);
          if (Array.isArray(types)) for (const o of [].concat(...Object.values(racine).filter(Array.isArray))) {
            const t = types[Number(o?.employment_type) - 1];
            if (t && o.url) { const url = new URL(o.url, adresse).href; if (!avant.has(url)) contratsListe.set(url, t.join(" ")); }
          }
        }
      }
      // Liste au format RSS (Avature…) : chaque <item> donne son titre et son lien.
      for (const [, item] of html.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
        const lien = (item.match(/<link>([^<]+)<\/link>/) ?? [])[1]?.trim();
        if (!lien || !re.test(lien)) continue;
        const titre = propreHtml((item.match(/<title>([\s\S]*?)<\/title>/) ?? [])[1]?.replace(/<!\[CDATA\[|\]\]>/g, "") ?? "");
        offres.set(new URL(entites(lien), adresse).href, titre);
      }
      await pause(300);
      // `parOffset` : liste paginée par « offset » (careercenter Prospective,
      // huit offres par page). On avance tant que des offres nouvelles arrivent.
      if (parOffset && i === aLire.length - 1 && offres.size > tailleAvant && aLire.length < 40) {
        const u = new URL([].concat(liste)[0]);
        u.searchParams.set("offset", String(aLire.length * parOffset));
        aLire.push(u.href);
      }
    }
    // `sauf` : liste d'une autre fiche (la police genevoise dans les offres de
    // l'État de Genève). Ses offres sont retirées ici : une offre, une fiche.
    if (sauf) {
      const autre = await (await lireUrl(sauf)).text();
      for (const m of autre.matchAll(/href="([^"#]+)"/g)) { try { offres.delete(new URL(entites(m[1]), sauf).href); } catch { /* lien illisible */ } }
    }
    return [...offres.entries()].map(([url, titre]) => ({
      // Référence : le chemin, plus l'identifiant quand l'offre est désignée
      // par « ?id= » (BearingPoint : même chemin pour toutes les offres).
      ref: (new URL(url).pathname.replace(/\/$/, "") + (["id", "jobId", "job_vacancy_id", "p_web_page_id"].map(k => new URL(url).searchParams.get(k)).find(Boolean) ? `?${["id", "jobId", "job_vacancy_id", "p_web_page_id"].map(k => new URL(url).searchParams.get(k)).find(Boolean)}` : "")).slice(-120), titre: titre || "offre", url,
      detail: async () => {
        const page = await lirePagePartagee(url);
        for (const m of page.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
          // Retours à la ligne bruts dans les textes (swatchgroup.com) : JSON
          // invalide à la lettre, mais lisible une fois ces caractères remplacés
          // par des espaces (hors des textes, ce sont de simples blancs).
          let o; try { o = JSON.parse(m[1].trim()); } catch { try { o = JSON.parse(m[1].trim().replace(/[\u0000-\u001f]+/g, " ")); } catch { continue; } }
          const jp = [].concat(o, o?.["@graph"] ?? []).flat().find(x => x && [].concat(x["@type"]).includes("JobPosting"));
          if (!jp) continue;
          const lieux = [].concat(jp.jobLocation ?? []).map(l => l?.address ?? {});
          const pays = a => a.addressCountry?.name ?? a.addressCountry ?? "";
          const a = lieux.find(x => /^(CH|CHE|switzerland|schweiz|suisse|svizzera)$/i.test(pays(x))) ?? lieux[0] ?? {};
          // `exiger` : liste partagée par plusieurs établissements (portail
          // Accor) ; l'offre doit nommer le bon (« Montreux »), sinon écartée.
          if (exiger && !new RegExp(exiger, "i").test(`${jp.title ?? ""} ${a.addressLocality ?? ""} ${jp.hiringOrganization?.name ?? ""} ${JSON.stringify(jp.jobLocation ?? "")}`)) return { suisse: false };
          // Texte encodé deux fois (swatchgroup.com : « &lt;div&gt; ») : décodé
          // une fois ici, pour que les balises soient retirées comme ailleurs.
          const decode = s => (typeof s === "string" && /&lt;[a-z]/i.test(s) ? entites(s) : s);
          // Portail qui ne publie que l'adresse du siège (Omega à Bienne) : une
          // offre de boutique nomme sa ville dans le titre (« Omega boutique
          // zürich ») ; elle est prise si c'est une localité suisse reconnue.
          const villeBoutique = (String(jp.title ?? "").normalize("NFC").match(/\bboutique\s+([\p{L}' -]{2,30}?)\s*(?:\([^)]*\))?\s*$/iu) ?? [])[1]?.trim();
          // Lieu de travail en « NPA ville » (swatchgroup.com : « 2613 Villeret »
          // dans la région, l'adresse du siège dans la rue « …10CH-2400 Le Locle »).
          const npaVille = v => (String(v ?? "").normalize("NFC").match(/(?:^|CH-?\s?)\d{4}\s+([\p{L}' .\/-]{2,40}?)\s*$/u) ?? [])[1]?.trim();
          const villeAdresse = a.addressLocality ? undefined : npaVille(a.addressRegion) ?? npaVille(a.streetAddress);
          const lieuBoutique = villeBoutique && cantonOffre(villeBoutique) ? villeBoutique.replace(/(^|[\s-])\p{L}/gu, c => c.toUpperCase()) : undefined;
          return {
            titre: jp.title, date: jp.datePosted, contrat: [].concat(jp.employmentType ?? [], contratsListe.get(url) ?? []).join(" "),
            html: [jp.responsibilities, jp.description].filter(Boolean).map(decode).join("<p></p>"),
            // Avec `exiger`, le « lieu » du portail est souvent le nom de l'établissement :
            // la ville de la fiche le remplace.
            // Sans localité, l'adresse postale peut la donner (« CH-2400 Le Locle »).
            lieu: lieuBoutique ?? (exiger ? villeAdresse : a.addressLocality ?? villeAdresse), suisse: !pays(a) || /^(CH|CHE|switzerland|schweiz|suisse|svizzera)$/i.test(pays(a)),
          };
        }
        // Site sans bloc JobPosting mais dont chaque page d'offre est sûre
        // (`pageSimple`, réglé à la main, ex. CSEM) : titre de la page et
        // résumé officiel. Le lien reste la page de l'offre chez l'employeur.
        if (pageSimple) {
          const h1 = propreHtml((page.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) ?? [])[1] ?? "");
          const resume = entites((page.match(/<meta[^>]+name="description"[^>]+content="([^"]*)"/i) ?? [])[1] ?? "");
          // Texte de l'annonce : le bloc principal de la page (<main>, sinon
          // <article>), sans menus, en-têtes, pieds de page ni scripts.
          const nettoye = page.replace(/<(script|style|nav|header|footer|form|noscript|svg)[\s\S]*?<\/\1>/gi, "");
          const bloc = (nettoye.match(/<main[\s\S]*?<\/main>/i) ?? nettoye.match(/<article[\s\S]*?<\/article>/i) ?? [])[0] ?? "";
          const corps = bloc.replace(/<h1[\s\S]*?<\/h1>/i, "");
          // Ces pages ne disent pas le pays : un titre qui nomme une place
          // étrangère (« Head of Investment Management Luxembourg ») est écarté.
          if (/\b(luxemb(ou)?rg|london|londres|paris|madrid|monaco|milan|dubai|singapore|singapour|hong kong|new york|montevideo|frankfurt|francfort|münchen|munich|berlin|wien|vienne|amsterdam|bruxelles|brussels)\b/i.test(h1)) return { suisse: false };
          // En-tête courant des pages d'offre : « 80%-100%, Zurich, fixed-term »
          // (ETH) : taux et lieu, lus seulement dans le début du texte.
          const tete = propreHtml(corps).slice(0, 300);
          const m = tete.match(/(\d{2,3})\s*%(?:\s*[-–]\s*(\d{2,3})\s*%)?\s*,\s*([A-ZÄÖÜÉ][\p{L}.' -]{1,40}?)\s*,/u);
          const taux = m ? [Number(m[1]), Number(m[2] ?? m[1])] : undefined;
          // Lieu à l'étranger (ETH Singapore) : écarté, comme un titre étranger.
          if (m && /\b(luxemb(ou)?rg|london|londres|paris|madrid|monaco|milan|dubai|singapore|singapour|hong kong|new york|montevideo|frankfurt|francfort|münchen|munich|berlin|wien|vienne|amsterdam|bruxelles|brussels|shanghai|beijing|tokyo|boston|san francisco)\b/i.test(m[3])) return { suisse: false };
          if (h1) return { titre: h1, html: propreHtml(corps).length > 200 ? corps : (resume ? `<p>${resume}</p>` : ""), suisse: true, ...(m ? { lieu: m[3].trim(), taux } : {}) };
        }
        // Pas de bloc JobPosting : ce n'est pas une page d'offre (ou on ne sait pas la lire).
        return { suisse: false };
      },
    }));
  },

  // Site « maison » sans flux ni bloc JobPosting complet : la liste dit où sont
  // les offres, la page de chacune donne son texte. Les réglages sont des
  // expressions régulières écrites à la main pour ce site, vérifiées une à une.
  // `bloc` : une offre dans la liste, groupes nommés url, titre, lieu.
  // `titre`, `lieu` : lus dans la page quand la liste ne les donne pas.
  // `corps` / `fin` : où commence et finit le texte de l'annonce.
  // `suisse` : doit se trouver dans le bloc (ou la page) d'une offre en Suisse.
  // `ville` : employeur d'un seul lieu. Sans ville ni lieu lu : aucun lieu.
  async maison({ liste, bloc, titre, lieu, corps, fin, suisse, sauf, ville, pages }) {
    const re = (m, o = "i") => (m ? new RegExp(m, o) : null);
    const [reTitre, reLieu, reCorps, reFin, reSuisse, reSauf] = [titre, lieu, corps, fin, suisse, sauf].map(m => re(m));
    const net = h => propreHtml(h ?? "").replace(/\s+/g, " ").trim();
    const offres = new Map();
    const adresses = [].concat(liste);
    for (let i = 0; i < adresses.length; i++) {
      const html = await lirePagePartagee(adresses[i]);
      const avant = offres.size;
      for (const m of html.matchAll(re(bloc, "gi"))) {
        const g = m.groups;
        let url; try { url = new URL(entites(g.url).replace(/#.*$/, ""), adresses[i]).href; } catch { continue; }
        const t = net(g.titre);
        if (offres.has(url) || reSauf?.test(`${t} ${url}`) || (reSuisse && g.lieu !== undefined && !reSuisse.test(g.lieu))) continue;
        const lieuListe = net(g.lieu).replace(reSuisse ?? /(?!)/, "").replace(/^[\s,]+|[\s,]+$/g, "");
        offres.set(url, { url, titre: t, lieu: lieuListe || ville, surListe: g.lieu !== undefined });
      }
      // `pages` : « ?page={n} », lues tant qu'elles apportent des offres.
      if (pages && offres.size > avant && adresses.length < 30) adresses.push(pages.replace("{n}", String(adresses.length)));
      await pause(300);
    }
    return [...offres.values()].map(o => {
      const u = new URL(o.url);
      return {
        ref: (u.pathname.replace(/\/$/, "") + (u.searchParams.get("jobID") ? `?${u.searchParams.get("jobID")}` : "")).slice(-120),
        titre: o.titre || "offre", url: o.url, lieu: o.lieu ?? "CH",
        detail: async () => {
          const page = (await lirePagePartagee(o.url)).replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|nav|form|noscript|svg|button)\b[\s\S]*?<\/\1>/gi, "");
          if (reSuisse && !o.surListe && !reSuisse.test(page)) return { suisse: false };
          const debut = page.match(reCorps);
          if (!debut) throw new Error("texte de l'annonce introuvable");
          const suite = page.slice(debut.index + debut[0].length);
          const arret = reFin ? suite.search(reFin) : -1;
          const lu = net(page.match(reLieu ?? /(?!)/)?.[1]);
          return {
            titre: net(page.match(reTitre ?? /(?!)/)?.[1]) || undefined,
            lieu: lu || undefined, html: suite.slice(0, arret > 0 ? arret : 20_000), suisse: true,
          };
        },
      };
    });
  },

  // Helbling : la liste publique (helbling.ch/de/karriere/jobs) range chaque
  // offre dans un <li data-tags="{location, employmentRange, type}">. Le lieu
  // et le contrat viennent de ces étiquettes ; le texte, de la page de l'offre.
  async helbling({ liste }) {
    const html = await (await lireUrl(liste)).text();
    const CONTRATS = { PermanentPosition: "permanent", Internship: "internship", Apprenticeship: "apprenti" };
    const offres = [];
    for (const [, tags, corps] of html.matchAll(/<li data-tags="([^"]*)"[^>]*>([\s\S]*?)<\/li>/g)) {
      let t; try { t = JSON.parse(entites(tags)); } catch { continue; }
      const lien = (corps.match(/href="([^"]+)"/) ?? [])[1];
      if (!lien || typeof t.location !== "string") continue;
      const url = new URL(entites(lien), liste).href;
      const lieu = t.location === "Zurich" ? "Zürich" : t.location;
      // Düsseldorf, Cambridge : sites à l'étranger, écartés.
      if (!SUISSE.test(lieu)) continue;
      const [min, max] = String(t.employmentRange ?? "").split("-").map(Number);
      offres.push({
        ref: new URL(url).pathname.replace(/\/$/, "").slice(-120),
        titre: propreHtml((corps.match(/<h2[^>]*>([\s\S]*?)<\/h2>/) ?? [])[1] ?? ""), url, lieu,
        contrat: CONTRATS[t.type] ?? "", ...(min ? { taux: [min, max || min] } : {}),
        detail: async () => {
          const page = await (await lireUrl(url)).text();
          const debut = page.search(/<h1[\s>]/i);
          const fin = page.search(/<footer[\s>]/i);
          const bloc = debut < 0 ? "" : page.slice(debut, fin > debut ? fin : undefined)
            .replace(/<(script|style|nav|form|noscript|svg)[\s\S]*?<\/\1>/gi, "").replace(/<h1[\s\S]*?<\/h1>/i, "");
          return { html: bloc };
        },
      });
    }
    return offres;
  },

  // Gruner : la page « offene Stellen » charge ses cartes depuis
  // /admin/modules/grjobs/cfc/Jobs.cfc (lieux, taux, lien /jobs/…). Le portail
  // Umantis du groupe donne la durée du contrat (« Unbefristet »), retrouvée
  // par le titre. Offres à l'étranger (Paris, Novi Sad, Manille…) écartées.
  async gruner({ liste, umantis }) {
    const html = await (await lireUrl(liste)).text();
    const CANTONS = /\((AG|AI|AR|BE|BL|BS|FR|GE|GL|GR|JU|LU|NE|NW|OW|SG|SH|SO|SZ|TG|TI|UR|VD|VS|ZG|ZH)\)/;
    const durees = new Map();
    if (umantis) {
      // 25 offres par page ; « &tc<id>=p1 » est la première, puis p2, p3…
      let suite = null;
      for (let p = 1; p <= 12; p++) {
        const u = await (await lireUrl(p > 1 && suite ? `${umantis}&${suite}=p${p}` : umantis)).text();
        suite ??= (u.match(/(tc\d+)=p\d+/) ?? [])[1];
        const avant = durees.size;
        for (const ligne of u.split("table-as-list__contentrow").slice(1)) {
          const titre = propreHtml((ligne.match(/HSTableLinkSubTitle[^>]*>([^<]*)/) ?? [])[1] ?? "");
          const duree = (ligne.match(/title="Befristung"[\s\S]*?class="column-value"[^>]*>([^<]*)/) ?? [])[1];
          if (titre && duree) durees.set(titre.toLowerCase().replace(/\s+/g, " ").trim(), duree.trim());
        }
        if (!suite || durees.size === avant) break;
        await pause(300);
      }
    }
    const offres = [];
    for (const carte of html.split(/class="boxed boxed-white/).slice(1)) {
      const lien = (carte.match(/href="([^"]+)"/) ?? [])[1];
      const titre = propreHtml((carte.match(/<strong>([\s\S]*?)<\/strong>/) ?? [])[1] ?? "");
      const [lieux = "", pensum = ""] = [...carte.matchAll(/<span>([^<]*)<\/span>/g)].map(m => entites(m[1]));
      const suisse = lieux.split(",").map(l => l.trim()).find(l => CANTONS.test(l) || SUISSE.test(l));
      if (!lien || !titre || !suisse) continue;
      const url = new URL(entites(lien), liste).href;
      const n = [...pensum.matchAll(/\d{2,3}/g)].map(m => Number(m[0])).filter(x => x >= 10 && x <= 100);
      offres.push({
        ref: new URL(url).pathname.slice(-120), titre, url,
        lieu: suisse.replace(CANTONS, "").trim(),
        contrat: durees.get(titre.toLowerCase().replace(/\s+/g, " ").trim()) ?? "",
        ...(n.length ? { taux: [Math.min(...n), Math.max(...n)] } : {}),
        detail: async () => {
          const page = await (await lireUrl(url)).text();
          const bloc = (page.match(/<main[\s\S]*?<\/main>/i) ?? [""])[0]
            .replace(/<(script|style|nav|form|noscript|svg)[\s\S]*?<\/\1>/gi, "");
          // Le texte commence au premier intertitre (« Tätigkeiten… ») : ce qui
          // précède répète le titre, les lieux, le taux et la date.
          const debut = bloc.search(/<h[2-4][^>]*>/i);
          return { html: debut > 0 ? bloc.slice(debut) : bloc };
        },
      });
    }
    return offres;
  },

  // Teamtailor : flux RSS public <site>/jobs.rss, avec lieux et pays.
  async teamtailor({ site }) {
    const xml = await (await lireUrl(`${site.replace(/\/$/, "")}/jobs.rss`)).text();
    const champ = (b, n) => entites((b.match(new RegExp(`<${n}>([\\s\\S]*?)</${n}>`)) ?? [])[1]?.replace(/<!\[CDATA\[|\]\]>/g, "").trim() ?? "");
    return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, b]) => {
      const lieux = [...b.matchAll(/<tt:location>([\s\S]*?)<\/tt:location>/g)].map(([, l]) => ({ ville: champ(l, "tt:city") || champ(l, "tt:name"), pays: champ(l, "tt:country") }));
      const suisse = lieux.find(l => /^(switzerland|schweiz|suisse|svizzera|ch)$/i.test(l.pays));
      return suisse ? { ref: champ(b, "guid"), titre: champ(b, "title"), lieu: suisse.ville, contrat: champ(b, "tt:role"), date: champ(b, "pubDate"), html: champ(b, "description"), url: champ(b, "link") } : null;
    }).filter(Boolean);
  },

  // Jibe (sites carrière d'Aon, d'AXA…) : interface publique /api/jobs.
  // Son champ « apply_url » mène à un formulaire de connexion : jamais
  // publié. Le lien est la page de l'offre, `${page}/${slug}`.
  async jibe({ site, filtre, page }) {
    const jobs = [];
    for (let n = 1; n <= 20; n++) {
      const r = await json(`${site}/api/jobs?${filtre}&limit=100&page=${n}`);
      jobs.push(...(r.jobs ?? []).map(j => j.data));
      if ((r.jobs ?? []).length < 100) break;
      await pause(400);
    }
    return jobs.filter(d => d.country_code === "CH" || /switzerland|schweiz|suisse/i.test(d.country ?? "")).map(d => ({
      ref: d.req_id ?? d.slug, titre: d.title, lieu: d.city, contrat: [d.employment_type, ...(d.tags2 ?? [])].filter(Boolean).join(" "),
      date: d.posted_date, html: [d.responsibilities, d.description].filter(Boolean).join("<p></p>"),
      url: `${page}/${d.slug}${d.language ? `?lang=${d.language}` : ""}`,
    }));
  },

  // Talentsoft : flux RSS public des offres (RhB, Victorinox), lu en français
  // puis en allemand (chaque langue ne liste que ses offres). Le lien est la
  // page de l'offre. Sans lieu publié (RhB), la ville de la fiche s'applique.
  async talentsoft({ site, cantons }) {
    const offres = new Map();
    for (const lcid of [1036, 1031, 2057]) {
      const xml = await (await lireUrl(`${site.replace(/\/$/, "")}/handlers/offerRss.ashx?LCID=${lcid}`)).text();
      for (const [, b] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
        const champ = n => entites((b.match(new RegExp(`<${n}>([\\s\\S]*?)</${n}>`)) ?? [])[1] ?? "").trim();
        const url = champ("link");
        const ref = url.match(/idOffre=(\d+)/)?.[1] ?? url;
        if (offres.has(ref)) continue;
        const desc = champ("description");
        const lieu = desc.match(/<b>(?:Lieu de travail|Arbeitsort|Location|Ort)\s*:\s*<\/b>([^<]*)/i)?.[1]?.trim();
        if (lieu && !lieuEnSuisse(lieu, { cantons })) continue;
        const corps = desc.replace(/^[\s\S]*?<b>(?:Description du poste|Beschreibung der Stelle|Job description)\s*:\s*<\/b>/i, "");
        offres.set(ref, { ref, titre: champ("title").replace(/^\d{4}-\d+\s*-\s*/, ""), lieu, contrat: [...b.matchAll(/<category>([^<]*)<\/category>/g)].map(m => entites(m[1])).join(" "), html: corps.replace(/\n/g, "<br>"), url });
      }
      await pause(300);
    }
    return [...offres.values()];
  },

  // Portails carrière du groupe Schwarz (team.lidl.ch) : la recherche que la
  // page d'offres interroge elle-même, en français puis en allemand. Le lien
  // est la page de l'offre sur le site de l'enseigne.
  async schwarz({ site, langues = ["fr", "de"] }) {
    const offres = new Map();
    for (const langue of langues) {
      for (let page = 1; page <= 60; page++) {
        const general = encodeURIComponent(JSON.stringify({ page, resultsPerPage: 50, sortField: "", sortOrder: "asc" }));
        const d = await json(`${site.replace(/\/$/, "")}/${langue}/api/v1/search?general=${general}`);
        for (const j of d.jobs ?? []) {
          if (j.client && j.client !== "CH") continue;
          const ref = String(j.requisitionId ?? j.postingId);
          if (!offres.has(ref)) offres.set(ref, { ref, titre: (j.title ?? "").replace(/^CH_/, "").replace(/(\s+\d){1,3}$/, ""), lieu: j.location?.city, contrat: [j.contractType, j.categories?.contract_duration?.value].filter(Boolean).join(" "), date: j.onlineFrom, html: j.descResponsibilities ?? "", url: j.jobDetailUrl });
        }
        // La page peut rendre moins que demandé : on suit le total annoncé.
        if (!(d.jobs ?? []).length || page * (d.meta?.resultsPerPage ?? 50) >= (d.meta?.totalCount ?? 0)) break;
        await pause(300);
      }
    }
    return [...offres.values()];
  },

  // Ashby : API publique du tableau d'offres, texte compris. Une offre sur
  // plusieurs sites prend son lieu suisse.
  async ashby({ compte }) {
    const d = await json(`https://api.ashbyhq.com/posting-api/job-board/${compte}`);
    return (d.jobs ?? []).map(j => {
      const lieux = [j.location, ...(j.secondaryLocations ?? []).map(l => l?.location), j.address?.postalAddress?.addressLocality].filter(Boolean);
      const suisse = lieux.find(l => SUISSE.test(l)) ?? (j.address?.postalAddress?.addressCountry && SUISSE_PAYS.test(j.address.postalAddress.addressCountry) ? j.location : null);
      return suisse ? { ref: j.id, titre: j.title, lieu: suisse, contrat: j.employmentType, date: j.publishedAt, html: j.descriptionHtml ?? "", url: j.jobUrl } : null;
    }).filter(Boolean);
  },

  // CVManager (hôtellerie suisse : Dolder, Alpina, Chedi) : l'interface que la
  // page carrière publique interroge elle-même, offres et textes compris.
  // `compte` : le nom de la page (cvmanager.ch/career/{compte}).
  async cvmanager({ compte }) {
    const d = await json("https://api.cvmanager.ch/CareerPageDTO/GetCareerPageDetailsByBranchUrl", { method: "POST", body: JSON.stringify({ urlname: compte }) });
    const date = v => { const m = /\((\d+)\)/.exec(v ?? ""); return m ? new Date(Number(m[1])).toISOString() : null; };
    return (d?.Vacancies ?? []).map(v => {
      const tr = v.VacancyTranslations ?? [];
      const t = ["fr", "de", "en", "it"].map(l => tr.find(x => x.LanguageCode === l)).find(Boolean) ?? tr[0] ?? {};
      const html = [t.JobDescription, t.JobProfile && `<h3>Profil</h3>${t.JobProfile}`, t.JobOffer, t.JobAdditionalJobDescription].filter(Boolean).join("\n");
      return {
        ref: String(v.IdVacancy), titre: t.Title || v.VacancyTitle, lieu: d.City || v.Region, contrat: v.EmploymentType,
        date: date(v.DateFrom), html, url: `https://cvmanager.ch${v.JobadUrl}`,
      };
    }).filter(o => o.titre && o.url);
  },

  // Recherche publique d'un portail carrière « dynamic-search » (Bell Food
  // Group) : la liste paginée par 12 que la page interroge elle-même, filtrée
  // sur la Suisse. `marques` : sociétés du groupe à garder (Hügli parmi Bell),
  // `sauf` : celles à écarter (qui ont leur propre fiche). Le texte vient du
  // bloc principal de la page de l'offre, qui est aussi le lien.
  async dynamicsearch({ site, marques, sauf }) {
    const garder = marques ? new Set(marques) : null, ecarter = new Set(sauf ?? []);
    const liste = [];
    for (let page = 1; page <= 30; page++) {
      const d = await json(`${site}/dynamic-search/default/j-job_search_public?locale=fr&limit=12&dateSort=desc&page=${page}&country%5B%5D=Suisse`);
      const r = d?.result ?? [];
      liste.push(...r);
      if (r.length < 12 || liste.length >= (d.total_count ?? 0)) break;
      await pause(200);
    }
    return liste
      .filter(j => (j.locations ?? []).some(l => l.country === "CH") && !j.is_internal_job && !j.exclude_from_listings)
      .filter(j => (!garder || garder.has(j.brand_logo_path)) && !ecarter.has(j.brand_logo_path))
      .map(j => ({
        ref: String(j.element_id), titre: j.title, lieu: (j.locations.find(l => l.country === "CH") ?? {}).city,
        contrat: j.contract_type_name, date: j.display_from_date ? new Date(j.display_from_date * 1000).toISOString() : undefined, url: j.detail_url,
        detail: async () => {
          const page = (await (await lireUrl(j.detail_url)).text()).replace(/<(script|style|nav|header|footer|form|noscript|svg|button)[\s\S]*?<\/\1>/gi, "");
          const bloc = ((page.match(/<main[\s\S]*?<\/main>/i) ?? [])[0] ?? "").replace(/<h1[\s\S]*?<\/h1>/i, "");
          return { html: propreHtml(bloc).length > 200 ? bloc : "" };
        },
      }));
  },

  // HiBob : l'interface publique que la page carrière (compte.careers.hibob.com)
  // interroge elle-même, texte compris. Offres hors de Suisse écartées.
  async hibob({ compte }) {
    const d = await json(`https://${compte}.careers.hibob.com/api/job-ad`, { headers: { companyidentifier: compte } });
    return (d?.jobAdDetails ?? [])
      .filter(j => /^(switzerland|schweiz|suisse)$/i.test(j.country ?? "") || SUISSE.test(j.site ?? ""))
      .map(j => ({
        ref: j.id, titre: j.title, lieu: (j.site ?? "").split(",")[0], contrat: j.employmentType,
        date: j.publishedAt ?? j.createdAt, html: j.description ?? "", url: `https://${compte}.careers.hibob.com/jobs/${j.id}`,
      }));
  },

  // Recruitee : API publique des offres.
  async recruitee({ compte }) {
    // Compte (« neho ») ou domaine propre au client (« careers.neho.ch »).
    const d = await json(`https://${compte.includes(".") ? compte : `${compte}.recruitee.com`}/api/offers/`);
    return (d.offers ?? []).filter(o => o.country_code === "CH" || SUISSE.test(`${o.city ?? ""} ${o.location ?? ""}`)).map(o => ({
      ref: o.id, titre: o.title, lieu: o.city ?? o.location, contrat: o.employment_type_code, date: o.created_at,
      html: o.description ?? "", url: o.careers_url,
    }));
  },
};

// ─── Synchronisation d'une entreprise ────────────────────────────────
const CHAMPS = ["langue", "metier", "canton", "title", "location", "contract_type", "taux_min", "taux_max", "apply_url"];
// Les deux fermetures qui attendent une confirmation la nuit suivante : le
// message d'erreur de la première nuit sert de mémoire.
const PREMIERE_NUIT_VIDE = "flux vide, première nuit";
const PREMIERE_NUIT_MASSIVE = "fermeture massive, première nuit";
/** La première nuit a eu lieu il y a au moins 16 h : une passe manuelle juste après ne la confirme pas. */
const confirmee = (src, marque) => String(src.derniere_erreur ?? "").startsWith(marque)
  && !!src.derniere_synchro && Date.now() - new Date(src.derniere_synchro).getTime() > 16 * 3600 * 1000;

async function synchroniser(src, essai) {
  const { company_id, outil, params } = src;
  const entreprise = src.companies.name;
  const lecteur = LECTEURS[outil];
  if (!lecteur) throw new Error(`outil non pris en charge : ${outil}`);

  // Certains flux listent la même offre deux fois (une par lieu ou par
  // langue) : une référence, une offre.
  const vues = new Set();
  const listees = (await lecteur(params, entreprise))
    .filter(o => o.ref && o.titre && !CANDIDATURE_SPONTANEE.test(o.titre))
    .filter(o => !vues.has(String(o.ref)) && vues.add(String(o.ref)));
  // Une offre dont le site ferme la page aux robots n'est pas reprise, même si
  // la liste, elle, est ouverte.
  const brutes = [];
  let refus;
  for (const o of listees) {
    try { if (/^https?:/.test(o.url ?? "")) await verifierRobots(o.url, u => requeteBrute(u, {}, 5, requeteBrute)); brutes.push(o); }
    catch (e) { if (!(e instanceof RefusRobots)) throw e; refus = e; }
  }
  if (refus && !brutes.length) throw refus;
  // Lecture par pages : la base rend au plus 1000 lignes à la fois, et Coop a
  // plus de deux mille offres. Sans cela, les offres au-delà de la millième
  // paraissaient nouvelles à chaque passage.
  const existantes = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await db.from("job_offers").select("id,source_ref,is_active,description," + CHAMPS.join(","))
      .eq("company_id", company_id).eq("source", outil).order("id").range(de, de + 999);
    if (error) throw new Error(`lecture des offres existantes : ${error.message}`);
    existantes.push(...data);
    if (data.length < 1000) break;
  }
  const parRef = new Map((existantes ?? []).map(o => [o.source_ref, o]));
  // Pages disparues constatées par liens.mjs : on relit l'offre pour prendre sa
  // nouvelle adresse, et une page toujours morte n'est pas remise en ligne.
  const { data: liens, error: erreurLiens } = await db.from("liens_offres").select("offre_id,url,echecs,job_offers!inner(company_id)")
    .eq("job_offers.company_id", company_id).eq("etat", "disparue").limit(1000);
  if (erreurLiens) throw new Error(`lecture des liens : ${erreurLiens.message}`);
  const mortes = new Map(liens.map(l => [l.offre_id, l]));
  const lienMort = ex => mortes.has(ex.id) && mortes.get(ex.id).url === ex.apply_url;
  const actives = (existantes ?? []).filter(o => o.is_active).length;

  // Garde-fou : un flux qui revient soudain vide alors qu'il portait plusieurs
  // offres est plus souvent cassé que réellement vidé. On ne ferme rien.
  if (brutes.length === 0 && actives >= 3) throw new Error(`flux vide alors que ${actives} offres sont en ligne : rien n'est fermé, à vérifier`);
  // Un flux vide pour une ou deux offres : on ne ferme qu'à la seconde nuit
  // vide de suite. Une page en panne un soir ne vide plus une petite fiche.
  if (brutes.length === 0 && actives > 0 && !confirmee(src, PREMIERE_NUIT_VIDE)) {
    throw new Error(`${PREMIERE_NUIT_VIDE} : ${actives} offre(s) en ligne, rien n'est fermé avant une seconde lecture vide`);
  }

  const maintenant = new Date().toISOString();
  const bilan = { lues: 0, ajoutees: [], modifiees: [], fermees: [], inchangees: 0, liensMorts: 0 };

  // 1. Lecture des pages d'offre utiles. Le détail (texte, date) ne se lit que
  // pour une offre nouvelle ou dont le titre a changé : d'un jour à l'autre,
  // l'essentiel ne bouge pas.
  // Plafond par entreprise : la tâche de nuit est coupée à 300 s. Migros
  // (plus de mille offres) dépassait seule ce temps et n'aboutissait jamais.
  // Passé le plafond, une offre nouvelle attend la nuit suivante (sans être
  // publiée à moitié) et une offre connue garde ce qu'elle avait.
  // SYNCHRO_LECTURE_MS : plafond relevé pour un rattrapage lancé à la main
  // (des offres restées sans texte nuit après nuit, faute de temps).
  const finLecture = Math.min(Date.now() + (Number(process.env.SYNCHRO_LECTURE_MS) || 150_000), finPasse - 25_000);
  for (const b of brutes) {
    const ex = parRef.get(String(b.ref));
    b._detailLu = !b.detail;
    if (b.detail && Date.now() > finLecture && (complet || !ex || ex.title !== titrePropre(b.titre) || !ex.description || lienMort(ex))) {
      if (!ex) { b._ecartee = true; b._illisible = true; }
      continue;
    }
    if (b.detail && (complet || !ex || ex.title !== titrePropre(b.titre) || !ex.description || lienMort(ex))) {
      // Une page d'offre illisible (404, retirée entre la liste et la
      // lecture) ne doit pas arrêter toute l'entreprise : on garde ce que
      // la liste a donné. Avant, une seule 404 bloquait Migros entière.
      let d;
      try { d = await b.detail(); } catch (e) {
        if (!ex) { b._ecartee = true; b._illisible = true; } // nouvelle : réessayée la nuit suivante
        continue;
      }
      if (d.suisse === false) { b._ecartee = true; continue; }
      Object.assign(b, Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)));
      b._detailLu = true;
      await pause(150);
    }
  }

  // 2. Phrases communes de l'entreprise (avantages, slogans, présentation),
  // calculées quand assez de textes sont lus, et gardées pour les passes où
  // seules quelques offres nouvelles le sont.
  // `sansTexte` : présentation de l'employeur placée avant le poste (Alpiq).
  if (params.sansTexte) for (const b of brutes) if (b.html) b.html = b.html.replace(new RegExp(params.sansTexte, "i"), "");
  const avecTexte = brutes.filter(b => !b._ecartee && b.html).map(b => ({ html: b.html, titre: b.titre }));
  let communes;
  if (avecTexte.length >= 8) {
    communes = phrasesCommunes(avecTexte);
    if (!essai) await db.from("sources_offres").update({ phrases_communes: [...communes] }).eq("company_id", company_id);
  } else {
    communes = new Set(src.phrases_communes ?? []);
  }

  const jumelles = new Set();
  for (const b of brutes) {
    if (b._ecartee) continue;
    // Une offre sans intitulé (lien d'image ou de bandeau pris pour une offre)
    // n'est jamais publiée.
    if (!titrePropre(b.titre ?? "").trim()) continue;
    // Villes frontalières homonymes d'une ville suisse : « Neuenburg am Rhein »
    // (Allemagne) passait pour Neuchâtel chez Migros.
    if (/neuenburg am rhein|weil am rhein|lörrach|loerrach|grenzach|waldshut|konstanz|singen \(hohentwiel\)|annemasse|saint-louis|mulhouse|ferney-voltaire/i.test(b.lieu ?? "")) continue;
    const ex = parRef.get(String(b.ref));
    const detailLu = b._detailLu;
    // Ville de repli quand le lieu de l'offre est illisible (pas « Multi-sites »).
    const ville = /multi/i.test(src.companies.city ?? "") ? null : src.companies.city;
    // Flux qui ne donne que le pays (« CH ») : pour une entreprise présente
    // seulement en Suisse, sa ville est la bonne réponse ; pour un groupe
    // présent partout (Avolta), mieux vaut aucun lieu qu'un lieu faux.
    if (/^\s*CH\s*$/.test(b.lieu ?? "") && params.cantons && ville) b.lieu = ville;
    // Lieu absent du flux mais donné en fin de titre (« Apprentissage de
    // logisticien CFC - Genève », « … - Berne (francophone) ») : repris
    // seulement si c'est une ville suisse connue.
    if (!b.lieu || /^\s*(CH|switzerland|schweiz|suisse)\s*$/i.test(b.lieu)) {
      const fin = (b.titre ?? "").match(/\s[-–]\s*(?:\d+\s+)?([^-–(),]{2,30}?)\s*(?:\([^)]*\))?\s*$/)?.[1]?.trim();
      if (fin && new RegExp(`^(?:${SUISSE.source})$`, "iu").test(fin)) b.lieu = fin;
    }
    const o = offre(b, entreprise, ville, communes);
    // Détail non relu : ce qu'il avait apporté (lien exact, contrat) reste
    // celui déjà en base, sinon l'offre paraîtrait modifiée à chaque passage.
    // Pour les outils dont la page d'offre apporte le lieu exact, le titre
    // officiel, le taux ou le contrat (Workday, rexx, Refline, Umantis…),
    // une passe sans relecture garde tout ce que la page avait apporté. Sans
    // cela, la nuit remplaçait le lieu lu sur la page par celui, plus pauvre,
    // de la liste : les données se dégradaient à chaque passe.
    const lienListe = o.apply_url;
    if (!detailLu && ex) for (const k of CHAMPS) o[k] = ex[k];
    if (!detailLu && ex && lienMort(ex) && lienListe) o.apply_url = lienListe;
    // Même règle pour le texte : un flux qui ne le porte pas (Manor, dont le
    // texte vient de la page de l'offre) ne doit pas effacer celui déjà lu.
    if (!detailLu && ex?.description && !o.description) o.description = ex.description;
    // Langue de l'annonce, pour le filtre d'Explorer.
    o.langue = langueOffre(o.title, o.description ?? ex?.description ?? "");
    // Métier (famille de postes), pour le tri par métier du panneau des offres et d'Explorer.
    o.metier = metierOffre(o.title, o.description ?? ex?.description ?? "");
    // Canton du lieu de travail, pour le filtre d'Explorer et les pages /emploi.
    // `lieuxCantons` : ville homonyme dont la page donne le canton (Hilti est à
    // Buchs SG, pas à Buchs ZH, alors que sa fiche est à Zurich).
    const lieu = o.location === undefined ? ex?.location : o.location;
    o.canton = params.lieuxCantons?.[lieu] ?? cantonPoste(lieu, src.companies.canton);
    // SuccessFactors sort une annonce une fois par langue du site, même saisie
    // dans une seule (Breitling : « Horloger » deux fois) : même titre, même
    // lieu, même texte, une seule offre. Le lecteur les range par référence,
    // le choix est donc le même chaque nuit ; la jumelle est fermée plus bas.
    if (outil === "successfactors" && o.location && (o.description ?? "").length >= 40) {
      const cle = `${o.title}|${o.location}|${o.description}`;
      if (jumelles.has(cle)) continue;
      jumelles.add(cle);
    }
    bilan.lues++;
    parRef.delete(o.source_ref);
    if (!ex) {
      bilan.ajoutees.push(o.title);
      if (!essai) {
        const { error } = await db.from("job_offers").insert({ ...o, company_id, source: outil, is_active: true, synced_at: maintenant });
        if (error) throw new Error(`insertion « ${o.title} » : ${error.message}`);
      }
      continue;
    }
    if (!ex.is_active && lienMort(ex) && mortes.get(ex.id).echecs >= 2 && o.apply_url === ex.apply_url) { bilan.liensMorts++; continue; }
    const descriptionChange = o.description !== undefined && (ex.description ?? null) !== (o.description ?? null);
    if (!ex.is_active || descriptionChange || CHAMPS.some(k => (ex[k] ?? null) !== (o[k] ?? null))) {
      if (process.env.SYNCHRO_DEBUG && bilan.modifiees.length < 3) {
        console.log(`[diff] ${entreprise} · ${o.title}`, JSON.stringify(Object.fromEntries([...CHAMPS, "description"].filter(k => o[k] !== undefined && (ex[k] ?? null) !== (o[k] ?? null)).map(k => [k, [ex[k], o[k]]]))).slice(0, 400));
      }
      bilan.modifiees.push(o.title);
      if (!essai) {
        const { created_at, description, ...maj } = o; void created_at;
        const champs = { ...maj, ...(description !== undefined ? { description } : {}), is_active: true, synced_at: maintenant };
        const { error } = await db.from("job_offers").update(champs).eq("id", ex.id);
        if (error) throw new Error(`mise à jour « ${o.title} » : ${error.message}`);
      }
    } else bilan.inchangees++;
  }
  // Garde-fou bis : tout le flux écarté (pages hors de Suisse, illisibles)
  // alors que des offres sont en ligne. CSEM a ainsi perdu ses 21 offres en
  // une passe. Rien n'est fermé.
  const ouvertesRestantes = [...parRef.values()].filter(e => e.is_active).length;
  if (bilan.lues === 0 && ouvertesRestantes >= 3) throw new Error(`aucune offre retenue sur ${brutes.length} lues alors que ${ouvertesRestantes} sont en ligne : rien n'est fermé, à vérifier`);
  const aFermer = [...parRef.values()].filter(ex => ex.is_active
    // Offre présente dans la liste mais page illisible : on ne la ferme pas.
    && !brutes.some(b => b._illisible && String(b.ref) === ex.source_ref));
  // Garde-fou ter : une lecture partielle (page tronquée, pagination arrêtée
  // trop tôt) ne doit pas fermer la moitié des offres d'un coup. Plus de la
  // moitié et au moins 10 : on attend la nuit suivante pour confirmer.
  if (aFermer.length >= 10 && aFermer.length > actives / 2 && !confirmee(src, PREMIERE_NUIT_MASSIVE)) {
    throw new Error(`${PREMIERE_NUIT_MASSIVE} : ${aFermer.length} offres sur ${actives} à fermer, rien n'est fermé avant une seconde lecture`);
  }
  for (const ex of aFermer) {
    bilan.fermees.push(ex.title);
    if (!essai) await db.from("job_offers").update({ is_active: false, synced_at: maintenant }).eq("id", ex.id);
  }
  // Employeur passé à un autre outil de recrutement : ses anciennes offres ne
  // seraient plus jamais relues, donc jamais fermées. Celles que l'entreprise
  // publie elle-même (sans source) ne sont pas concernées.
  if (bilan.lues > 0) {
    const { data: anciennes } = await db.from("job_offers").select("id,title").eq("company_id", company_id).eq("is_active", true).not("source", "is", null).neq("source", outil).limit(1000);
    for (const a of anciennes ?? []) bilan.fermees.push(a.title);
    if (!essai && anciennes?.length) await db.from("job_offers").update({ is_active: false, synced_at: maintenant }).in("id", anciennes.map(a => a.id));
  }
  return { entreprise, outil, ...bilan };
}


/** Retire les offres reprises d'un employeur. Celles qu'il publie lui-même (sans source) restent. */
async function retirerOffres(company_id) {
  const { data, error } = await db.from("job_offers").update({ is_active: false, synced_at: new Date().toISOString() })
    .eq("company_id", company_id).eq("is_active", true).not("source", "is", null).select("id");
  if (error) throw new Error(`retrait des offres : ${error.message}`);
  return data.length;
}

/**
 * Rien ne reste en ligne sans preuve récente : ni liste lue, ni page ouverte.
 * Retire les offres des employeurs dont la lecture échoue depuis trop
 * longtemps : on ne sait plus si elles sont encore ouvertes. Rien n'est
 * supprimé, la première lecture réussie les remet en ligne. Si trop
 * d'employeurs sont touchés à la fois, la panne est chez nous : rien n'est fermé.
 */
async function fermerPerimees(journal) {
  const limite = new Date(Date.now() - JOURS_SANS_LECTURE * 24 * 3600 * 1000).toISOString();
  const { data: sources, error } = await db.from("sources_offres").select("company_id,derniere_reussite,companies(name)").eq("actif", true);
  if (error) throw new Error(error.message);
  const muettes = sources.filter(s => s.derniere_reussite && s.derniere_reussite < limite);
  if (!muettes.length) return 0;
  if (tropDePannes(muettes.length, sources.length)) { journal(`⚠ ${muettes.length} employeurs sans lecture depuis ${JOURS_SANS_LECTURE} jours : trop pour être leur faute, rien n'est fermé`); return 0; }
  let n = 0;
  for (const m of muettes) {
    // La liste ne répond plus, mais la page de l'offre, elle, vient d'être vue ouverte : elle reste.
    const { data: ouvertes, error: e1 } = await db.from("job_offers").select("id,liens_offres(ouverte_le)")
      .eq("company_id", m.company_id).eq("is_active", true).not("source", "is", null).limit(1000);
    if (e1) throw new Error(e1.message);
    const ids = ouvertes.filter(o => !([o.liens_offres].flat()[0]?.ouverte_le >= limite)).map(o => o.id);
    for (let i = 0; i < ids.length; i += 100) await db.from("job_offers").update({ is_active: false, synced_at: new Date().toISOString() }).in("id", ids.slice(i, i + 100));
    if (ids.length) { n += ids.length; journal(`${m.companies.name} : sans preuve depuis ${JOURS_SANS_LECTURE} jours, ${ids.length} offre(s) retirée(s)`); }
  }
  return n;
}

// ─── Passe complète ──────────────────────────────────────────────────
/**
 * Synchronise toutes les sources actives (ou celles dont le nom contient
 * `filtre`). Les entreprises synchronisées il y a le plus longtemps passent en
 * premier ; passé `budgetMs`, aucune nouvelle entreprise n'est commencée et la
 * passe suivante reprend là. Rend un bilan lisible.
 *
 * `uneFoisParNuit` (passes automatiques) : ne relit pas une source lue depuis moins de 20 h.
 * @param {{ client: any, essai?: boolean, complet?: boolean, filtre?: string, budgetMs?: number, uneFoisParNuit?: boolean, journal?: (ligne: string) => void }} options
 */
export async function synchroniserTout({ client, essai = false, complet: relireTout = false, filtre, budgetMs = Infinity, uneFoisParNuit = false, journal = () => {} }) {
  brancherCarnet(client);
  db = client;
  complet = relireTout;
  const debut = Date.now();
  // Une entreprise commencée juste avant la fin du budget a encore ~45 s :
  // la passe se termine avant les 300 s de la fonction.
  finPasse = Number.isFinite(budgetMs) ? debut + budgetMs + 45_000 : Infinity;
  const { data: sources, error } = await db.from("sources_offres")
    .select("company_id,outil,params,derniere_synchro,derniere_erreur,phrases_communes,companies(name,city,canton)")
    .eq("actif", true)
    .order("derniere_synchro", { ascending: true, nullsFirst: true });
  if (error) throw new Error(error.message);
  // Plusieurs noms possibles, séparés par « | ».
  const noms = (filtre ?? "").toLowerCase().split("|").map(x => x.trim()).filter(Boolean);
  // Passe automatique : chaque employeur n'est lu qu'une fois par nuit. Les
  // passes suivantes ne reprennent que ce qui n'a pas pu l'être. Relire tout
  // cinq fois par nuit faisait bloquer Workie par certains serveurs (Umantis,
  // 403 sur ses 29 clients le 16 décembre).
  const ilYa20h = Date.now() - 20 * 3600 * 1000;
  const choisies = sources.filter(s => noms.length
    ? noms.some(n => s.companies.name.toLowerCase().includes(n))
    : !uneFoisParNuit || relireTout || !s.derniere_synchro || new Date(s.derniere_synchro).getTime() < ilYa20h || aReprendre(s));

  const resultats = [];
  let i = 0;
  let reportees = 0;
  // Plusieurs entreprises peuvent partager le même serveur (Workday regroupe
  // ses clients sur wd1, wd3, wd5…). Sur un serveur partagé, une seule
  // entreprise à la fois : dix requêtes simultanées y valent un refus (429).
  // Umantis sert tous ses clients depuis les mêmes serveurs : un à la fois aussi.
  const serveur = s => s.outil === "workday" ? s.params.hote.split(".").slice(1).join(".")
    : s.outil === "umantis" ? "umantis"
    : `${s.outil}:${JSON.stringify(s.params)}`;
  const occupes = new Set();
  await Promise.all(Array.from({ length: Math.min(EN_PARALLELE, choisies.length) }, async () => {
    while (i < choisies.length) {
      if (Date.now() - debut > budgetMs) { reportees = Math.max(reportees, choisies.length - i); break; }
      const k = choisies.findIndex((s, j) => j >= i && !occupes.has(serveur(s)));
      if (k < 0) { await pause(200); continue; }
      [choisies[i], choisies[k]] = [choisies[k], choisies[i]];
      const s = choisies[i++];
      occupes.add(serveur(s));
      try {
        const b = await synchroniser(s, essai);
        resultats.push(b);
        journal(`${b.entreprise} : +${b.ajoutees.length} ~${b.modifiees.length} −${b.fermees.length}`);
        if (!essai) await db.from("sources_offres").update({ derniere_synchro: new Date().toISOString(), derniere_reussite: new Date().toISOString(), dernier_bilan: { lues: b.lues, ajoutees: b.ajoutees.length, modifiees: b.modifiees.length, fermees: b.fermees.length }, derniere_erreur: null }).eq("company_id", s.company_id);
      } catch (e) {
        const message = messageErreur(e);
        // Le site ne veut pas être lu : ses offres quittent Workie tout de
        // suite. Chaque nuit, seule la question est reposée.
        const n = e instanceof RefusRobots && !essai ? await retirerOffres(s.company_id) : 0;
        resultats.push(e instanceof RefusRobots
          ? { entreprise: s.companies.name, outil: s.outil, refus: message, lues: 0, ajoutees: [], modifiees: [], fermees: Array(n).fill("refus du site") }
          : { entreprise: s.companies.name, outil: s.outil, erreur: message });
        journal(`⚠ ${s.companies.name} : ${message}`);
        // Coupée par la fin du temps : elle n'a pas été lue, elle reste en tête
        // de file pour la passe suivante. Les autres erreurs attendent la nuit
        // suivante, pour ne pas marteler un serveur qui refuse.
        const coupee = message.startsWith("passe terminée");
        if (!essai) await db.from("sources_offres").update({ ...(coupee ? {} : { derniere_synchro: new Date().toISOString() }), derniere_erreur: message.slice(0, 500) }).eq("company_id", s.company_id);
      } finally { occupes.delete(serveur(s)); }
    }
  }));

  // Seulement dans la passe automatique : une passe à la main sur un nom ne
  // juge pas les autres employeurs.
  const retirees = !essai && uneFoisParNuit ? await fermerPerimees(journal) : 0;
  const erreurs = resultats.filter(r => r.erreur);
  const total = k => resultats.reduce((n, r) => n + (r[k]?.length ?? 0), 0);
  return {
    entreprises: resultats.length,
    reportees,
    offres: resultats.reduce((n, r) => n + (r.lues ?? 0), 0),
    ajoutees: total("ajoutees"), modifiees: total("modifiees"), fermees: total("fermees") + retirees,
    erreurs: erreurs.map(r => ({ entreprise: r.entreprise, outil: r.outil, erreur: r.erreur })),
    details: resultats.filter(r => !r.erreur && (r.ajoutees.length || r.modifiees.length || r.fermees.length))
      .sort((a, b) => a.entreprise.localeCompare(b.entreprise))
      .map(r => ({ entreprise: r.entreprise, lues: r.lues, ajoutees: r.ajoutees, modifiees: r.modifiees.length, fermees: r.fermees })),
    duree: Math.round((Date.now() - debut) / 1000),
    // Quelques sites en panne une nuit, c'est normal : ils sont notés dans
    // sources_offres et repris la nuit suivante. Au-delà d'un cinquième en
    // erreur, c'est notre côté qui cloche.
    echec: erreurs.length > Math.max(2, resultats.length / 5),
  };
}

// Lecteurs exposés pour les essais (scripts, tests).
export { LECTEURS, requete };
