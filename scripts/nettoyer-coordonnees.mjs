// Retire des aperçus déjà en base les phrases qui portent le nom ou les
// coordonnées d'une personne. Même règle que la synchronisation.
//   node scripts/nettoyer-coordonnees.mjs [--essai]
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { sansCoordonnees } from "../src/lib/synchroOffres/regles.mjs";

const env = Object.fromEntries(fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter(l => l.includes("=") && !l.startsWith("#"))
  .map(l => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim().replace(/^"|"$/g, "")]));
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const essai = process.argv.includes("--essai");
let lues = 0, changees = 0, dernier = "00000000-0000-0000-0000-000000000000";
for (;;) {
  const { data, error } = await db.from("job_offers").select("id,description").not("source", "is", null).not("description", "is", null).gt("id", dernier).order("id").limit(1000);
  if (error) throw new Error(error.message);
  for (const o of data) {
    const d = sansCoordonnees(o.description);
    if (d === o.description) continue;
    changees++;
    if (essai) { if (changees <= 25) console.log("−", o.description.slice(0, 420), "\n+", d, "\n"); continue; }
    const { error: e } = await db.from("job_offers").update({ description: d }).eq("id", o.id);
    if (e) throw new Error(e.message);
  }
  lues += data.length;
  if (data.length < 1000) break;
  dernier = data.at(-1).id;
}
console.log(`${lues} aperçus lus, ${changees} ${essai ? "à nettoyer" : "nettoyés"}`);
