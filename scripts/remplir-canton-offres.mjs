// (Re)calcule la colonne `canton` des offres (canton du lieu de travail) et ne
// met à jour que celles qui changent. À relancer après un ajout de localités
// dans cantons.mjs. La synchro l'écrit ensuite d'elle-même.
//
//   node scripts/remplir-canton-offres.mjs [--essai]
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { cantonPoste } from "../src/lib/synchroOffres/cantons.mjs";
const essai = process.argv.includes("--essai");
const env = Object.fromEntries(fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter(l => l.includes("=")).map(l => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim().replace(/^"|"$/g, "")]));
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const parCanton = new Map(), inconnus = new Map();
let lues = 0, dernier = "00000000-0000-0000-0000-000000000000";
for (;;) {
  const { data, error } = await db.from("job_offers").select("id,location,canton,companies(canton)").eq("is_active", true).gt("id", dernier).order("id").limit(1000);
  if (error) throw error;
  if (!data.length) break;
  dernier = data.at(-1).id;
  lues += data.length;
  for (const o of data) {
    const c = cantonPoste(o.location, o.companies?.canton);
    if (!c) inconnus.set(o.location, (inconnus.get(o.location) ?? 0) + 1);
    if (c !== o.canton) parCanton.set(c, [...(parCanton.get(c) ?? []), o.id]);
  }
}
let changees = 0;
for (const [canton, ids] of parCanton) {
  changees += ids.length;
  if (!essai) for (let i = 0; i < ids.length; i += 200) {
    const { error } = await db.from("job_offers").update({ canton }).in("id", ids.slice(i, i + 200));
    if (error) throw error;
  }
}
console.log(`${lues} offres lues, ${changees} ${essai ? "à changer" : "changées"}, ${[...inconnus.values()].reduce((a, b) => a + b, 0)} sans canton`);
console.log([...inconnus].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([l, n]) => `${l} (${n})`).join(" · "));
