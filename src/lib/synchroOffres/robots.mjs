// Les consignes que chaque site donne aux robots (robots.txt, RFC 9309).
//
// Avant toute lecture, on demande au site ce qu'il accepte. Un site qui dit non
// n'est pas lu, et ses offres quittent Workie. On ne contourne rien, et on ne
// se fait jamais passer pour un navigateur : le robot s'appelle WorkieSync.

const NOM = "workiesync";
const DUREE = 3 * 3600 * 1000;

/** Le site refuse : ce n'est pas une panne, on n'insiste pas. */
export class RefusRobots extends Error {
  constructor(url, regle) {
    super(`refus robots.txt (${regle}) : ${url}`);
    this.name = "RefusRobots";
  }
}

/** Les règles qui nous concernent : notre nom s'il est cité, sinon « * ». */
export function reglesRobots(texte) {
  const groupes = [];
  let groupe = null, dansAgents = false;
  for (const ligne of String(texte ?? "").replace(/^\uFEFF/, "").split(/\r\n|\r|\n/)) {
    const m = ligne.replace(/#.*/, "").trim().match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const cle = m[1].toLowerCase(), valeur = m[2].trim();
    if (cle === "user-agent") {
      if (!dansAgents) groupes.push(groupe = { agents: [], regles: [] });
      groupe.agents.push(valeur.toLowerCase());
      dansAgents = true;
    } else if (cle === "allow" || cle === "disallow") {
      dansAgents = false;
      if (groupe && valeur) groupe.regles.push({ permis: cle === "allow", motif: valeur });
    }
  }
  const nous = groupes.filter(g => g.agents.some(a => a.split("/")[0].trim() === NOM));
  return (nous.length ? nous : groupes.filter(g => g.agents.includes("*"))).flatMap(g => g.regles);
}

const versRegex = motif => {
  const fin = motif.endsWith("$");
  const corps = (fin ? motif.slice(0, -1) : motif).replace(/[.+?^{}()|[\]\\$]/g, "\\$&").replace(/\*+/g, ".*");
  return new RegExp(`^${corps}${fin ? "$" : ""}`);
};

/** La règle la plus longue l'emporte ; à égalité, l'autorisation. Rend le motif qui interdit, ou null. */
export function regleQuiInterdit(regles, url) {
  const u = new URL(url);
  const chemin = u.pathname + u.search;
  if (chemin === "/robots.txt") return null;
  let choix = null;
  for (const r of regles) {
    if (!versRegex(r.motif).test(chemin)) continue;
    if (!choix || r.motif.length > choix.motif.length || (r.motif.length === choix.motif.length && r.permis)) choix = r;
  }
  return choix && !choix.permis ? choix.motif : null;
}

/**
 * Ce que vaut la réponse du site à notre question.
 * 403 : le site nous refuse. 404 et autres 4xx : il ne donne aucune consigne.
 * 429, 5xx : on ne sait pas, donc on ne lit pas cette fois.
 */
export function consignes(status, texte) {
  if (status === 403) return [{ permis: false, motif: "/" }];
  if (status === 429 || status >= 500 || status < 200) throw new Error(`${status} consignes robots.txt illisibles`);
  if (status !== 200 || /^\s*<(?:!doctype|html|\?xml)/i.test(texte)) return [];
  return reglesRobots(texte);
}

const JOUR = 24 * 3600 * 1000;
const memoire = new Map();
let carnet = null;

/**
 * Garde les consignes en base : une question par site et par jour, au lieu
 * d'une par passe. Chaque client (nuit, contrôle des pages, script) la branche.
 */
export function brancherCarnet(client) { carnet = client; }

// Workday sert des dizaines d'employeurs derrière le même service : posées
// d'un coup, nos questions étaient refusées (429). Une à la fois par maison,
// deux secondes entre deux.
const files = new Map();
function chacunSonTour(hote, faire) {
  const maison = hote.split(".").slice(-2).join(".");
  const avant = files.get(maison);
  const p = (avant ?? Promise.resolve()).then(() => (avant ? new Promise(r => setTimeout(r, 2000)) : null)).then(faire);
  files.set(maison, p.catch(() => {}));
  return p;
}

async function demander(origin, lire) {
  let garde = null;
  if (carnet) garde = (await carnet.from("robots_consignes").select("statut,texte,lu_le").eq("origine", origin).maybeSingle()).data;
  const age = garde ? Date.now() - Date.parse(garde.lu_le) : Infinity;
  if (age < JOUR) return consignes(garde.statut, garde.texte);
  try {
    const r = await chacunSonTour(new URL(origin).hostname, () => lire(`${origin}/robots.txt`));
    const texte = await r.text();
    const regles = consignes(r.status, texte);
    if (carnet) await carnet.from("robots_consignes").upsert({ origine: origin, statut: r.status, texte: r.status === 200 ? texte.slice(0, 500_000).replaceAll("\u0000", "") : "", lu_le: new Date().toISOString() });
    return regles;
  } catch (e) {
    // Le site ne répond pas : ses dernières consignes connues valent encore
    // quelques jours (RFC 9309, 2.4). Sans elles, on ne lit pas.
    if (garde && age < 7 * JOUR) return consignes(garde.statut, garde.texte);
    throw /robots\.txt/.test(e.message) ? e : new Error(`${e.message} : consignes robots.txt illisibles`);
  }
}

/** Lève RefusRobots si le site ne veut pas de cette lecture. `lire(url)` rend { status, text() }. */
export async function verifierRobots(url, lire) {
  const { origin } = new URL(url);
  let ici = memoire.get(origin);
  if (!ici || Date.now() - ici.t > DUREE) {
    ici = { t: Date.now(), p: demander(origin, lire) };
    memoire.set(origin, ici);
    // Une panne ne dure pas trois heures : on redemandera dans cinq minutes.
    ici.p.catch(() => { ici.t = Date.now() - DUREE + 5 * 60_000; });
  }
  const regle = regleQuiInterdit(await ici.p, url);
  if (regle) throw new RefusRobots(url, regle);
}
