// Tailles préparées des images des pubs Morinaj (le site les demande en .wNNN.webp).
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { preparerVariantes } from "../src/lib/variantesImage";
config({ path: ".env.local", quiet: true });
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const { data } = await db.from("ad_campaigns").select("id, image_url").eq("company_id", "e8ba2c02-3d44-4652-a814-81adfadbbc14");
for (const c of data ?? []) {
  const chemin = String(c.image_url).split("/object/public/covers/")[1];
  const original = Buffer.from(await (await fetch(c.image_url)).arrayBuffer());
  console.log(chemin, await preparerVariantes(db as never, chemin, original));
}
