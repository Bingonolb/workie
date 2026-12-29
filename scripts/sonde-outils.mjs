#!/usr/bin/env node
/**
 * Repère l'outil de recrutement intégré à la page carrière des fiches sans
 * offres ni source : iframe, script ou lien vers un portail connu. Ne modifie
 * rien ; écrit des propositions à vérifier avec le lecteur correspondant.
 *
 *   node scripts/sonde-outils.mjs [--sortie fichier.json]
 */
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

const fichierEnv = new URL("../.env.local", import.meta.url);
const env = Object.fromEntries(fs.readFileSync(fichierEnv, "utf8").split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")]; }));
const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const SIGNATURES = [
  ["personio", /([a-z0-9-]+)\.jobs\.personio\.(?:de|com)/i],
  ["recruitee", /([a-z0-9-]+)\.recruitee\.com/i],
  ["teamtailor", /([a-z0-9-]+)\.teamtailor\.com/i],
  ["greenhouse", /(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io\/(?:embed\/job_board\/js\?for=)?([a-z0-9_-]+)/i],
  ["lever", /jobs\.(?:eu\.)?lever\.co\/([a-z0-9_-]+)/i],
  ["smartrecruiters", /(?:careers|jobs)\.smartrecruiters\.com\/([A-Za-z0-9_-]+)/i],
  ["ashby", /jobs\.ashbyhq\.com\/([A-Za-z0-9_.-]+)/i],
  ["workday", /([a-z0-9-]+\.wd\d+\.myworkdayjobs\.com\/(?:[a-z]{2}-[A-Z]{2}\/)?[A-Za-z0-9_-]+)/],
  ["successfactors", /(career\d*\.(?:successfactors|sapsf)\.(?:eu|com)\/career\?company=[A-Za-z0-9]+)/i],
  ["umantis", /(recruitingapp-\d+(?:\.de)?\.umantis\.com|[a-z0-9.-]+\/Vacancies\/\d+)/i],
  ["refline", /apply\.refline\.ch\/(\d+)/i],
  ["prospective", /(ohws\.prospective\.ch\/public\/v1\/(?:medium|careercenter)\/\d+)/i],
  ["rexx", /([a-z0-9.-]+\.rexx-systems\.com)/i],
  ["softgarden", /([a-z0-9-]+)\.softgarden\.io/i],
  ["abacus", /([a-z0-9-]+\.abacuscity\.ch)/i],
  ["cvmanager", /cvmanager\.ch\/career\/([a-z0-9_]+)/i],
  ["hibob", /([a-z0-9-]+)\.careers\.hibob\.com/i],
  ["join", /join\.com\/companies\/([a-z0-9-]+)/i],
  ["talentsoft", /([a-z0-9-]+)\.talent-soft\.com/i],
  // Portail SuccessFactors « RMK » sur domaine propre : liens « /go/<page>/<n>/ ».
  ["successfactors", /https?:\/\/([a-z0-9.-]+)\/go\/[^"'\s]+\/\d+\//i],
  ["soliquejson",/live\.solique\.ch\/([A-Za-z0-9_-]+)/i],
  ["soliqueflux", /([a-z0-9/._-]*solique\/scripts\/data\.json)/i],
  ["jsonld", /"@type"\s*:\s*"JobPosting"/],
];

const { data } = await client.from("companies").select("id, name, website_url, sector").not("website_url", "is", null).or("masquee.is.null,masquee.eq.false");
const { data: src } = await client.from("sources_offres").select("company_id");
const avecSource = new Set((src ?? []).map(s => s.company_id));
const liste = (data ?? []).filter(c => !avecSource.has(c.id));
const resultat = [];
const lire = async u => { try { const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0 (compatible; WorkieSync/1.0; +https://www.workie.ch)", "Accept-Language": "fr-CH,fr;q=0.9,de;q=0.8" }, signal: AbortSignal.timeout(15000) }); return r.ok ? { url: r.url, html: await r.text() } : null; } catch { return null; } };
await Promise.all(Array.from({ length: 10 }, async () => {
  while (liste.length) {
    const c = liste.shift();
    const p = await lire(c.website_url);
    if (!p) continue;
    let html = p.html;
    // Iframes de la page : souvent l'outil lui-même.
    for (const m of [...html.matchAll(/<iframe[^>]+src="([^"]+)"/gi)].slice(0, 3)) {
      try { const f = await lire(new URL(m[1].replace(/&amp;/g, "&"), p.url).href); if (f) html += `\n<!--iframe ${f.url}-->\n` + f.html; } catch { /* */ }
    }
    // Un clic plus loin : la page « offres d'emploi » liée depuis la page carrière
    // (les TL : carrière → carrieres.t-l.ch/go/…).
    const suivre = [...new Set([...p.html.matchAll(/href="([^"#]+)"/gi).map(m => m[1].replace(/&amp;/g, "&"))])]
      .filter(h => /offres?-d-?emploi|offres-emploi|postes|stellen|jobs?\b|vacanc|karriere|carriere|careers?/i.test(h) && !/\.(pdf|jpg|png)$/i.test(h))
      .map(h => { try { return new URL(h, p.url).href; } catch { return null; } })
      .filter(h => h && h !== p.url && new URL(h).hostname.split(".").slice(-2).join(".") === new URL(p.url).hostname.split(".").slice(-2).join("."))
      .slice(0, 3);
    for (const h of suivre) { const s = await lire(h); if (s) html += `\n<!--page ${s.url}-->\n` + s.html; }
    const trouves = [];
    for (const [outil, re] of SIGNATURES) { const m = html.match(re); if (m) trouves.push(`${outil}:${m[1] ?? ""}`); }
    if (trouves.length) { resultat.push({ nom: c.name, secteur: c.sector, url: c.website_url, trouves }); console.log(`${c.name} | ${trouves.join(" ")}`); }
  }
}));
const i = process.argv.indexOf("--sortie");
if (i > 0) fs.writeFileSync(process.argv[i + 1], JSON.stringify(resultat, null, 1));
