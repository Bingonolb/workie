// Campagnes Morinaj, facturées hors Stripe (2026-12-02). Lancé une seule fois.
import "dotenv/config";
import { config } from "dotenv";
import sharp from "sharp";
import { randomUUID } from "crypto";
import { createClient } from "@supabase/supabase-js";
import { prixForfait, tarifEffectif } from "../src/lib/ads/pricing";

config({ path: ".env.local", quiet: true });
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const MORINAJ = "e8ba2c02-3d44-4652-a814-81adfadbbc14";
const LUC = "08379e49-efb1-4429-8402-86e6eb5f3db4";
const DEBUT = "2026-12-02";
const FIN = "2027-03-02"; // trois mois
const JOURS = 90;

const PUBS = [
  {
    image: "https://www.morinaj.ch/wp-content/uploads/sites/24/2024/05/dji_fly_20260908_110440_653_1788858632754_photo_optimized-scaled.jpg",
    headline: "5 villas contiguës à Vallorbe",
    body: "Trois niveaux habitables et une vue dégagée sur la plaine, au centre de Vallorbe.",
    url: "https://www.morinaj.ch/portfolio/6-logements-vallorbe-vd/",
    cantons: ["VD", "NE", "GE", "FR"],
  },
  {
    image: "https://www.morinaj.ch/wp-content/uploads/sites/24/2024/05/Image-02-scaled.jpg",
    headline: "11 appartements au cœur de Vallorbe",
    body: "Des logements spacieux avec vue sur la plaine, réalisés en 2026-2027.",
    url: "https://www.morinaj.ch/portfolio/__trashed-3/",
    cantons: ["VD", "NE", "GE", "FR"],
  },
  {
    image: "https://www.morinaj.ch/wp-content/uploads/sites/24/2025/12/675_MS_AP02_abgabe-scaled.jpg",
    headline: "2 immeubles neufs à Wünnewil-Flamatt",
    body: "Entre Berne et Fribourg, des appartements lumineux dans un cadre calme.",
    url: "https://www.morinaj.ch/portfolio/2-immeubles-wunnewil-flamatt-fr/",
    cantons: ["FR", "BE"],
  },
];

for (const p of PUBS) {
  const brut = Buffer.from(await (await fetch(p.image)).arrayBuffer());
  const webp = await sharp(brut).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  const chemin = `ads/${MORINAJ}/${randomUUID()}.webp`;
  const { error: e1 } = await db.storage.from("covers").upload(chemin, webp, { contentType: "image/webp", cacheControl: "31536000" });
  if (e1) throw e1;
  const image_url = db.storage.from("covers").getPublicUrl(chemin).data.publicUrl;
  const { data, error } = await db.from("ad_campaigns").insert({
    user_id: LUC, company_id: MORINAJ, format: "square", image_url,
    headline: p.headline, body_text: p.body, cta_label: "Découvrir le projet", cta_url: p.url,
    target_cantons: p.cantons, target_sectors: [],
    daily_budget_chf: tarifEffectif(p.cantons, [], JOURS), total_budget_chf: prixForfait(p.cantons, [], JOURS), cpm_chf: 0,
    start_date: DEBUT, end_date: FIN, status: "active",
    admin_note: "Facturée hors Stripe (facture externe), renouvelable par périodes de 3 mois.",
  }).select("id, headline, end_date").single();
  if (error) throw error;
  console.log(data, `${Math.round(webp.length / 1024)} Ko`);
}
