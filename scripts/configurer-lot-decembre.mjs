// Sources ajoutées le 2026-12-05 : fiches des catégories non publiées dont
// l'outil de recrutement a été repéré (scripts/outils-recrutement.json).
// Chaque source est vérifiée à l'essai avant d'être laissée active.
//
//   node scripts/configurer-lot-decembre.mjs
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
const env = Object.fromEntries(fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter(l => l.includes("=")).map(l => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim().replace(/^"|"$/g, "")]));
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const CH = { country: ["Switzerland"] };
const ph = (hote, chemin = "global/en", langue = "en_global") => ({ hote, chemin, langue, filtre: CH });
const wd = (hote, site) => ({ hote, site, tenant: hote.split(".")[0] });
const SOURCES = [
  ["Procivis", "recruitee", { compte: "careers.procivis.ch" }],
  ["Bexio", "recruitee", { compte: "careers.bexio.com" }],
  ["FC Basel 1893", "recruitee", { compte: "jobs.fcb.ch" }],
  ["ExtraHop", "greenhouse", { compte: "extrahopnetworks" }],
  ["MixPanel", "greenhouse", { compte: "mixpanel" }],
  ["Vercel", "greenhouse", { compte: "vercel" }],
  ["Figma", "greenhouse", { compte: "figma" }],
  ["Netlify", "greenhouse", { compte: "netlify" }],
  ["Vectra AI", "greenhouse", { compte: "vectraaiinc" }],
  ["Stability AI", "greenhouse", { compte: "stabilityai" }],
  ["Kuros Biosciences", "greenhouse", { compte: "kurosbiosciences" }],
  ["Contentsquare", "lever", { compte: "contentsquare" }],
  ["Palantir Technologies", "lever", { compte: "palantir" }],
  ["Thermo Fisher Scientific", "phenom", ph("jobs.thermofisher.com")],
  ["Cisco", "phenom", ph("careers.cisco.com")],
  ["Roche", "phenom", ph("careers.roche.com")],
  ["Danaher", "phenom", ph("jobs.danaher.com")],
  ["ABB Robotics", "phenom", { ...ph("careers.abb"), employeur: "robot" }],
  ["Kuehne+Nagel", "phenom", ph("jobs.kuehne-nagel.com")],
  ["Zimmer Biomet", "phenom", ph("careers.zimmerbiomet.com", "us/en", "en_us")],
  ["NTT DATA", "phenom", ph("careers.nttdata.com")],
  ["Qualtrics", "phenom", ph("www.qualtrics.com", "careers/us/en", "en_us")],
  ["Mondelez", "phenom", ph("www.mondelezinternational.com", "careers/jobs", "en_global")],
  ["The North Face", "workday", { ...wd("vfc.wd5.myworkdayjobs.com", "vfc_careers"), employeur: "north face" }],
  ["Becton Dickinson", "workday", wd("bdx.wd1.myworkdayjobs.com", "EXTERNAL_CAREER_SITE_USA")],
  ["Zebra Technologies", "workday", wd("zebra.wd501.myworkdayjobs.com", "Zebra_careers")],
  ["Darktrace", "workday", wd("darktrace.wd3.myworkdayjobs.com", "DarktaceExternal")],
  ["Nike", "workday", wd("nike.wd1.myworkdayjobs.com", "nke")],
  ["Dentsu", "workday", wd("dentsuaegis.wd3.myworkdayjobs.com", "DAN_GLOBAL")],
  ["Menarini", "workday", wd("menarini.wd103.myworkdayjobs.com", "Menarini_Global_Careers")],
  ["Qiagen", "workday", wd("qiagen.wd502.myworkdayjobs.com", "QIAGEN")],
  ["Sartorius Stedim Biotech", "workday", wd("sartorius.wd3.myworkdayjobs.com", "sartoriuscareers")],
  ["Stryker", "workday", wd("stryker.wd1.myworkdayjobs.com", "StrykerCareers")],
  ["Temenos", "workday", wd("temenos.wd103.myworkdayjobs.com", "Temenoscareers")],
  ["Lidl", "sfclassique", { hote: "career5.successfactors.eu", compte: "lidlstiftuP2", toutSuisse: true }],
  ["Bachem", "sfclassique", { hote: "career5.successfactors.eu", compte: "Bachem" }],
  ["Cargill", "sfclassique", { hote: "career2.successfactors.eu", compte: "cargill" }],
  ["HSBC Private Bank", "sfclassique", { hote: "career2.successfactors.eu", compte: "hsbcholdin" }],
  ["SAP", "successfactors", { site: "https://jobs.sap.com" }],
  ["Worldline", "successfactors", { site: "https://jobs.worldline.com" }],
  ["Wipro", "successfactors", { site: "https://careers.wipro.com" }],
  ["HCLTech", "successfactors", { site: "https://careers.hcltech.com" }],
  ["Grünenthal", "successfactors", { site: "https://careers.grunenthal.com" }],
  ["Dachser", "successfactors", { site: "https://careers.dachser.com" }],
  ["Marti", "umantis", { base: "https://recruitingapp-3032.umantis.com", cantons: true }],
  ["Stadler Rail", "umantis", { base: "https://recruitingapp-2787.umantis.com" }],
  ["Ringier", "umantis", { base: "https://recruitingapp-1011.umantis.com" }],
  ["Transa Backpacking", "rexx", { liste: "https://transa-portal.rexx-systems.com/" }],
  ["WWF Suisse", "rexx", { liste: "https://wwf-portal.rexx-systems.com/" }],
  ["Loomis", "rexx", { liste: "https://jobs.loomis.ch/" }],
  ["Threema", "teamtailor", { site: "https://new.career.threema.com" }],
  ["Doodle", "teamtailor", { site: "https://careers.doodle.com" }],
  ["Liip", "teamtailor", { site: "https://jobs.liip.ch" }],
  ["Tamedia", "teamtailor", { site: "https://jobs.tamedia.ch" }],
  ["Nordica", "teamtailor", { site: "https://tecnicagroup.teamtailor.com" }],
  ["Experis", "avature", { liste: "https://workmyway.avature.net/Opportunities?client=manpower%20switzerland" }],
];
{
  const { data: toutes } = await db.from("companies").select("id,name");
  const lignes = [];
  for (const [nom, outil, params] of SOURCES) {
    const c = toutes.find(x => x.name === nom);
    if (!c) { console.log(`introuvable : ${nom}`); continue; }
    lignes.push({ company_id: c.id, outil, params, actif: true });
  }
  const { error } = await db.from("sources_offres").upsert(lignes, { onConflict: "company_id" });
  console.log(error?.message ?? `ok, ${lignes.length} sources`);
}
