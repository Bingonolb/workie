// Ouvre la page des offres en ligne et retire celles qui ont disparu (deux constats).
//   node scripts/verifier-liens.mjs [minutes] [--essai]
// La même passe tourne au fil de la journée sur Vercel (api/cron/liens-offres).
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { verifierLiens } from "../src/lib/synchroOffres/liens.mjs";

const env = Object.fromEntries(fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter(l => l.includes("=") && !l.startsWith("#"))
  .map(l => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim().replace(/^"|"$/g, "")]));
const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const minutes = Number(process.argv.slice(2).find(a => /^\d+$/.test(a)) ?? 4);
const { retirees, ...bilan } = await verifierLiens({ client, budgetMs: minutes * 60_000, essai: process.argv.includes("--essai"), journal: l => console.log(l) });
console.log(bilan, `${retirees.length} retirées`);
for (const r of retirees) console.log("  −", r);
