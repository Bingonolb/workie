/**
 * Le domaine officiel d'une entreprise, tiré de son site, et le test qui dit
 * si une adresse e-mail en fait partie.
 *
 * « https://www.jobs.omega.ch/fr » donne « omega.ch », et une adresse en
 * « @omega.ch » ou « @rh.omega.ch » correspond. On compare le domaine
 * enregistrable (les deux derniers niveaux), ce qui suffit pour la Suisse et
 * les domaines génériques ; les rares « .co.uk » tombent en validation
 * manuelle, ce qui reste sûr.
 *
 * Les messageries publiques ne prouvent rien : elles passent toujours en
 * validation manuelle.
 */

const MESSAGERIES = new Set([
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "hotmail.ch", "live.com", "msn.com",
  "yahoo.com", "yahoo.fr", "icloud.com", "me.com", "gmx.ch", "gmx.net", "gmx.de", "bluewin.ch",
  "sunrise.ch", "hispeed.ch", "protonmail.com", "proton.me", "orange.fr", "free.fr", "wanadoo.fr",
]);

function registrable(hote: string): string {
  const parties = hote.toLowerCase().replace(/\.$/, "").split(".").filter(Boolean);
  return parties.slice(-2).join(".");
}

export function domaineOfficiel(siteWeb: string | null | undefined): string | null {
  if (!siteWeb) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(siteWeb) ? siteWeb : `https://${siteWeb}`);
    const d = registrable(url.hostname);
    return d.includes(".") && !MESSAGERIES.has(d) ? d : null;
  } catch {
    return null;
  }
}

export function emailValide(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

/** Vrai si l'adresse appartient au domaine officiel (sous-domaines compris). */
export function emailDuDomaine(email: string, domaine: string | null): boolean {
  if (!domaine || !emailValide(email)) return false;
  const hote = email.split("@")[1].toLowerCase();
  if (MESSAGERIES.has(hote)) return false;
  return hote === domaine || hote.endsWith(`.${domaine}`);
}

/**
 * Domaines partagés : une adresse de ces domaines ne prouve pas qu'on
 * représente une fiche précise. Administrations (tous les offices fédéraux sont
 * en admin.ch), hautes écoles (étudiants et anciens y ont une adresse), et
 * hébergeurs de candidatures (le site d'offres de la fiche n'est pas le domaine
 * de l'entreprise). Une demande sur ces domaines passe toujours par la
 * validation manuelle.
 */
const DOMAINES_PARTAGES = new Set([
  "admin.ch", "ch.ch", "be.ch", "ge.ch", "vd.ch", "zh.ch", "fr.ch", "vs.ch", "ne.ch", "ju.ch", "ti.ch", "lu.ch",
  "ag.ch", "bs.ch", "bl.ch", "sg.ch", "so.ch", "tg.ch", "gr.ch", "zg.ch", "sz.ch", "sh.ch", "ar.ch", "ai.ch",
  "gl.ch", "nw.ch", "ow.ch", "ur.ch", "stadt-zuerich.ch", "lausanne.ch", "geneve.ch", "bern.ch",
  "unige.ch", "unil.ch", "epfl.ch", "ethz.ch", "uzh.ch", "unibe.ch", "unibas.ch", "unifr.ch", "unine.ch",
  "unisg.ch", "unilu.ch", "usi.ch", "hes-so.ch", "zhaw.ch", "bfh.ch", "fhnw.ch", "supsi.ch", "heig-vd.ch",
  "myworkdayjobs.com", "workday.com", "smartrecruiters.com", "successfactors.eu", "successfactors.com",
  "umantis.com", "refline.ch", "lever.co", "ashbyhq.com", "oraclecloud.com", "csod.com", "ttcportals.com",
  "cvmanager.ch", "jobs.ch", "jobup.ch", "greenhouse.io", "teamtailor.com", "personio.de", "personio.com",
  "softgarden.de", "softgarden.io", "dvinci.de", "join.com", "prospective.ch", "recruitee.com", "bamboohr.com",
  "icims.com", "taleo.net", "jobvite.com", "workable.com", "concludis.de", "coveto.de", "abacus.ch",
]);

export function domainePartage(domaine: string | null): boolean {
  return !!domaine && DOMAINES_PARTAGES.has(domaine);
}
