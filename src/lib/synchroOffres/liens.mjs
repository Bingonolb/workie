// Ouvre la page de chaque offre en ligne, comme le ferait un candidat.
//
// Lire la liste officielle d'un employeur ne suffit pas : elle garde parfois
// une offre fermée, et une page change parfois d'adresse. Une offre dont la
// page a disparu est retirée après deux constats. Elle revient d'elle-même à la
// lecture suivante de l'employeur si sa page rouvre ou change d'adresse.

import { requete } from "./moteur.mjs";
import { RefusRobots, brancherCarnet } from "./robots.mjs";
import { entites } from "./regles.mjs";

const HEURE = 3600 * 1000;
const pause = ms => new Promise(r => setTimeout(r, ms));

/** « until the position is filled » est une phrase courante d'offre ouverte : elle n'est pas ici. */
const FERMEE = new RegExp([
  "no longer (?:available|active|accepting|online|open)", "might have closed, or it has been removed",
  "(?:job|position|vacancy|posting) (?:has been|is) (?:closed|expired|removed)", "(?:position|vacancy) has been filled",
  "nicht mehr (?:verfügbar|aktiv|ausgeschrieben|online)", "bereits besetzt", "keine publikation gefunden",
  "(?:offre|annonce|poste)[^.]{0,40} n['’]est plus (?:disponible|en ligne|active|d['’]actualité)", "n['’]est plus ouverte? aux candidatures", "(?:offre|annonce) (?:expirée|clôturée)", "déjà (?:été )?pourvu",
].join("|"), "i");

const mots = s => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(m => m.length > 3);
const lisible = html => String(html ?? "").replace(/<(script|style|noscript|template)[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

function pageGenerale(demandee, finale, cherches) {
  const chemin = u => { try { return decodeURIComponent(new URL(u).pathname).replace(/\/+$/, ""); } catch { return String(u); } };
  if (!finale || chemin(finale) === chemin(demandee)) return false;
  const but = mots(chemin(finale)).join(" ");
  return !/\d{3}/.test(chemin(finale)) && !cherches.some(m => but.includes(m));
}

/**
 * Ce que dit la page d'une offre.
 * @returns {"ouverte" | "disparue" | "inconnue"} « inconnue » : refus, panne, ou page qui ne montre rien sans navigateur.
 */
export function jugerPage({ status, html, titre, demandee, finale }) {
  if (status === 404 || status === 410) return "disparue";
  if (status !== 200) return "inconnue";
  if (FERMEE.test(entites(lisible(html)))) return "disparue";
  const cherches = mots(titre).slice(0, 6);
  if (!cherches.length) return "inconnue";
  const presents = [...new Set(mots(entites(String(html ?? ""))))].join(" ");
  const part = cherches.filter(m => presents.includes(m)).length / cherches.length;
  // Renvoyée vers une page générale (accueil, liste) : son adresse ne porte ni
  // numéro ni mot du titre. Elle peut citer le poste par hasard : il faut alors
  // tous les mots pour la croire ouverte.
  if (pageGenerale(demandee, finale, cherches)) return part === 1 ? "inconnue" : "disparue";
  if (part >= 0.5) return "ouverte";
  return "inconnue";
}

/**
 * Deux constats avant de retirer : à une heure d'écart, ou à douze heures si
 * plus de la moitié d'un site disparaît d'un coup (maintenance, refonte).
 */
export function aRetirer({ echecs, disparueDepuis, massif }, maintenant = Date.now()) {
  if (echecs < 1 || !disparueDepuis) return false;
  return maintenant - new Date(disparueDepuis).getTime() >= (massif ? 12 : 0.9) * HEURE;
}

/** Les serveurs de Prospective et d'Umantis portent des dizaines d'employeurs et limitent les demandes. */
const rythme = site => site === "prospective" ? 2000 : site === "umantis" ? 1000 : 300;

/**
 * Vérifie les offres les plus anciennement ouvertes, un site à la fois par serveur.
 * @param {{ client: any, budgetMs?: number, essai?: boolean, journal?: (l: string) => void }} options
 */
export async function verifierLiens({ client, budgetMs = 230_000, essai = false, journal = () => {} }) {
  brancherCarnet(client);
  const fin = Date.now() + budgetMs;
  const offres = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await client.rpc("offres_a_verifier").range(de, de + 999);
    if (error) throw new Error(`offres à vérifier : ${error.message}`);
    offres.push(...data);
    if (data.length < 1000) break;
  }
  const sites = new Map();
  for (const o of offres) sites.set(o.site, [...(sites.get(o.site) ?? []), o]);
  const file = [...sites.entries()].sort((a, b) => b[1].length - a[1].length);
  const bilan = { aVerifier: offres.length, verifiees: 0, ouvertes: 0, disparues: 0, inconnues: 0, retirees: [] };

  const unSite = async ([site, liste]) => {
    const lues = [];
    let refus = 0;
    for (const o of liste) {
      if (Date.now() > fin || refus >= 4) break;
      let etat = "inconnue", http = null, interdite = false;
      try {
        const r = await requete(o.url, { headers: { "Accept-Language": "fr-CH,fr;q=0.9,de;q=0.8,en;q=0.7" } });
        http = r.status;
        etat = jugerPage({ status: r.status, html: await r.text(), titre: o.titre, demandee: o.url, finale: r.url });
      } catch (e) {
        // Le site ferme cette page aux robots : l'offre est retirée aussitôt.
        if (e instanceof RefusRobots) { etat = "disparue"; interdite = true; }
        // Autre erreur : panne, « inconnue ».
      }
      if (interdite) { lues.push({ ...o, etat, http, interdite }); continue; }
      if (http === null || [403, 429, 503].includes(http)) {
        refus++;
        // Trop de demandes : l'offre n'a pas été vue, elle reste en tête de file.
        if (http === 429) { if (Date.now() + 15_000 < fin) await pause(15_000); continue; }
      } else refus = 0;
      lues.push({ ...o, etat, http });
      await pause(rythme(site));
    }
    const mortes = lues.filter(o => o.etat === "disparue" && !o.interdite).length;
    const massif = mortes >= 10 && mortes > lues.length / 2;
    if (massif) journal(`⚠ ${site} : ${mortes} pages disparues sur ${lues.length}, à confirmer dans 12 heures`);
    const maintenant = new Date().toISOString();
    const lignes = [], retirer = [];
    for (const o of lues) {
      bilan.verifiees++;
      bilan[`${o.etat}s`]++;
      // Une page qui change d'adresse repart de zéro.
      const suite = o.url === o.url_vue;
      const avant = suite ? o.echecs : 0;
      const depuis = suite && avant ? o.disparue_depuis : maintenant;
      const retiree = o.etat === "disparue" && (o.interdite || avant >= 2 || aRetirer({ echecs: avant, disparueDepuis: depuis, massif }));
      if (retiree && o.active) { retirer.push(o.id); bilan.retirees.push(`${o.titre} · ${o.url}`); }
      lignes.push({
        offre_id: o.id, url: o.url, etat: o.etat, http: o.http, verifie_le: maintenant,
        echecs: o.etat === "ouverte" ? 0 : o.etat === "disparue" ? (retiree ? 2 : 1) : avant,
        disparue_depuis: o.etat === "ouverte" ? null : o.etat === "disparue" || avant ? depuis : null,
        ouverte_le: o.etat === "ouverte" ? maintenant : suite ? o.ouverte_le : null,
      });
    }
    if (essai) return;
    for (let i = 0; i < lignes.length; i += 200) {
      const { error } = await client.from("liens_offres").upsert(lignes.slice(i, i + 200));
      if (error) throw new Error(`état des liens : ${error.message}`);
    }
    for (let i = 0; i < retirer.length; i += 100) {
      const { error } = await client.from("job_offers").update({ is_active: false, synced_at: maintenant }).in("id", retirer.slice(i, i + 100));
      if (error) throw new Error(`retrait des offres : ${error.message}`);
    }
  };

  let k = 0;
  await Promise.all(Array.from({ length: 25 }, async () => {
    while (k < file.length && Date.now() < fin) await unSite(file[k++]);
  }));
  return bilan;
}
