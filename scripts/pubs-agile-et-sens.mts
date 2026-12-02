// Pubs Agile et Sens (Explorer + Swipe), hors Stripe, 1 mois (2026-12).
import { config } from "dotenv";
import sharp from "sharp";
import { readFileSync } from "fs";
import { randomUUID } from "crypto";
import { createClient } from "@supabase/supabase-js";
import { preparerVariantes } from "../src/lib/variantesImage";
import { prixForfait, tarifEffectif } from "../src/lib/ads/pricing";
config({ path: ".env.local", quiet: true });
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const ADMIN = "b25969db-60d6-4398-b470-25d13c4be773";
const ROMANDIE = ["GE", "VD", "NE", "JU", "FR", "VS"];
const auj = new Date().toISOString().slice(0, 10);
const fin = (() => { const d = new Date(`${auj}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1); return d.toISOString().slice(0, 10); })();
const brut = readFileSync(process.argv[2]);
const { width = 0, height = 0 } = await sharp(brut).metadata();

async function deposer(img: Buffer) {
  const webp = await sharp(img).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 84 }).toBuffer();
  const chemin = `ads/user_${ADMIN}/${randomUUID()}.webp`;
  const { error } = await db.storage.from("covers").upload(chemin, webp, { contentType: "image/webp", cacheControl: "31536000" });
  if (error) throw error;
  await preparerVariantes(db as never, chemin, webp);
  return db.storage.from("covers").getPublicUrl(chemin).data.publicUrl;
}
// Explorer : bande paysage autour du visage (haut du portrait).
const hauteurBande = Math.round(width * 0.62);
const paysage = await sharp(brut).extract({ left: 0, top: Math.round(height * 0.11), width, height: Math.min(hauteurBande, height) }).toBuffer();
const imageCarre = await deposer(paysage);
const imageSwipe = await deposer(brut);

const base = {
  user_id: ADMIN, company_id: null,
  headline: "Des équipes qui comprennent pourquoi",
  body_text: "Agile et Sens forme et accompagne vos équipes : normes ISO, intelligence collective et conduite du changement.",
  cta_label: "Découvrir", cta_url: "https://agile-et-sens.ch/index.html",
  target_cantons: ROMANDIE, target_sectors: [], cpm_chf: 0,
  daily_budget_chf: tarifEffectif(ROMANDIE, [], 30), total_budget_chf: prixForfait(ROMANDIE, [], 30),
  start_date: auj, end_date: fin, status: "active",
  admin_note: "Agile et Sens. Facturée hors Stripe (facture externe), 1 mois.",
};
for (const [format, image_url] of [["square", imageCarre], ["swipe", imageSwipe]] as const) {
  const { data, error } = await db.from("ad_campaigns").insert({ ...base, format, image_url }).select("id, format, end_date").single();
  if (error) throw error;
  console.log(data);
}
console.log({ width, height, bande: hauteurBande });
