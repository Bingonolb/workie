// Pubs Themelio (Explorer + Swipe) et versions Swipe des pubs Morinaj, hors Stripe (2026-12).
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
const finMois = (() => { const d = new Date(`${auj}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1); return d.toISOString().slice(0, 10); })();

// 1) Themelio : photo fournie par Luc
const brut = readFileSync(process.argv[2]);
const webp = await sharp(brut).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
const chemin = `ads/user_${ADMIN}/${randomUUID()}.webp`;
const { error: e1 } = await db.storage.from("covers").upload(chemin, webp, { contentType: "image/webp", cacheControl: "31536000" });
if (e1) throw e1;
await preparerVariantes(db as never, chemin, webp);
const image_url = db.storage.from("covers").getPublicUrl(chemin).data.publicUrl;
const themelio = {
  user_id: ADMIN, company_id: null, image_url,
  headline: "Le bien-être financier de vos équipes",
  body_text: "Themelio accompagne vos collaborateurs en difficulté financière pour leur redonner sérénité et énergie.",
  cta_label: "Découvrir l'offre", cta_url: "https://themelio.ch/?public=entreprises",
  target_cantons: ROMANDIE, target_sectors: [], cpm_chf: 0,
  daily_budget_chf: tarifEffectif(ROMANDIE, [], 30), total_budget_chf: prixForfait(ROMANDIE, [], 30),
  start_date: auj, end_date: finMois, status: "active",
  admin_note: "Facturée hors Stripe (facture externe), 1 mois.",
};
for (const format of ["square", "swipe"]) {
  const { data, error } = await db.from("ad_campaigns").insert({ ...themelio, format }).select("id, format, end_date").single();
  if (error) throw error;
  console.log("Themelio", data);
}

// 2) Morinaj : une version Swipe de chaque pub Explorer
const { data: carres } = await db.from("ad_campaigns").select("*").eq("company_id", "e8ba2c02-3d44-4652-a814-81adfadbbc14").eq("format", "square");
for (const c of carres ?? []) {
  const { id: _id, created_at: _c, updated_at: _u, impression_count: _i, click_count: _k, spent_chf: _s, ...reste } = c as Record<string, unknown>;
  const { data, error } = await db.from("ad_campaigns").insert({ ...reste, format: "swipe" }).select("id, headline, end_date").single();
  if (error) throw error;
  console.log("Morinaj swipe", data);
}
