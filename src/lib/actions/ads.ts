"use server";

import { revaliderPage } from "@/lib/revaliderPage";
import { revalidateTag } from "next/cache";
import { randomUUID } from "crypto";
import { headers } from "next/headers";
import { createClient, getNiveauAal } from "@/lib/supabase/server";
import { getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { publiciteOuverte } from "@/lib/ouverture";
import { tarifEffectif, prixForfait, dureeValide, dateDeFin } from "@/lib/ads/pricing";
import { verifierAnnonce } from "@/lib/ads/moderation";
import { estSuspendueParSignalements, decalerFin, montantARembourser } from "@/lib/ads/remboursement";
import Stripe from "stripe";
import type { AdFormat } from "@/lib/ads/pricing";
import { captureServerError } from "@/lib/monitoring";
import { tRequete } from "@/i18n/requete";
import { empreinteDuJour } from "@/lib/empreinte";

async function getViewerGeo(): Promise<{ canton: string | null; city: string | null }> {
  try {
    const h = await headers();
    // Vercel injects these automatically on all deployments
    const region = h.get("x-vercel-ip-country-region"); // e.g. "GE", "VD", "ZH"
    const city   = h.get("x-vercel-ip-city");           // e.g. "Geneva"
    return { canton: region ?? null, city: city ?? null };
  } catch { return { canton: null, city: null }; }
}

/** Returns the viewer's canton via IP geolocation (Vercel header). */
export async function getViewerCanton(): Promise<string | null> {
  const geo = await getViewerGeo();
  return geo.canton;
}

export type AdCampaign = {
  id: string;
  company_id: string | null;
  user_id?: string | null;
  format: AdFormat;
  image_url: string;
  headline: string;
  body_text: string | null;
  cta_label: string;
  cta_url: string;
  target_cantons: string[];
  target_sectors: string[];
  daily_budget_chf: number;
  total_budget_chf: number;
  spent_chf: number;
  cpm_chf: number;
  start_date: string;
  end_date: string | null;
  status: "payment_pending" | "pending" | "active" | "paused" | "completed" | "rejected";
  admin_note: string | null;
  impression_count: number;
  click_count: number;

  stripe_session_id: string | null;
  paid_at: string | null;
  /** Instant de la mise en pause. La reprise décale la fin d'autant. */
  paused_at?: string | null;
  created_at: string;
};

/**
 * Ce qu'une campagne expose publiquement.
 *
 * Les champs financiers étaient déjà retirés. user_id ne l'était pas : la
 * réponse publique livrait donc l'identifiant de compte du propriétaire de
 * chaque campagne, permettant de relier une personne à sa publicité et
 * d'énumérer des comptes. Rien dans l'affichage n'en avait besoin.
 */
export type PublicAdCampaign = Omit<
  AdCampaign,
  "spent_chf" | "total_budget_chf" | "daily_budget_chf" | "cpm_chf" | "user_id"
>;

async function requireBusiness() {
  const [user, supabase] = await Promise.all([getUser(), createClient()]);
  if (!user) throw new Error("Non authentifié");
  const { data: profile } = await supabase.from("profiles").select("claimed_company_id").eq("id", user.id).maybeSingle();
  if (!profile?.claimed_company_id) throw new Error("Aucune entreprise liée");
  return { user, supabase, companyId: profile.claimed_company_id as string };
}

async function requireUser() {
  const [user, supabase] = await Promise.all([getUser(), createClient()]);
  if (!user) throw new Error("Non authentifié");
  return { user, supabase };
}

async function requireAdmin() {
  const [user, supabase] = await Promise.all([getUser(), createClient()]);
  if (!user) throw new Error("Non authentifié");
  const { data } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (data?.role !== "admin") throw new Error("Accès refusé");
  if ((await getNiveauAal()) !== "aal2") throw new Error("Double authentification requise");
  return { user };
}

// ── Getters ────────────────────────────────────────────────────────────────────

export async function getBusinessCampaigns(): Promise<{ campaigns?: AdCampaign[]; error?: string }> {
  try {
    const { supabase, companyId } = await requireBusiness();
    const { data, error } = await supabase
      .from("ad_campaigns")
      .select("*")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false });
    if (error) return { error: error.message };
    return { campaigns: (data ?? []) as unknown as AdCampaign[] };
  } catch (e) { return { error: (e as Error).message }; }
}

export async function getUserCampaigns(): Promise<{ campaigns?: AdCampaign[]; error?: string }> {
  try {
    const { supabase, user } = await requireUser();
    const { data, error } = await supabase
      .from("ad_campaigns")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    if (error) return { error: error.message };
    return { campaigns: (data ?? []) as unknown as AdCampaign[] };
  } catch (e) { return { error: (e as Error).message }; }
}

export async function getUserCampaignDailyStats(campaignId: string): Promise<{ day: string; impressions: number; clicks: number }[]> {
  try {
    const { supabase, user } = await requireUser();
    // Ownership check: ensure this campaign belongs to the calling user
    const { data: owned } = await supabase.from("ad_campaigns").select("id").eq("id", campaignId).eq("user_id", user.id).maybeSingle();
    if (!owned) return [];
    const { data } = await supabase.rpc("get_campaign_daily_stats", { p_campaign_id: campaignId });
    return (data ?? []).map((r: { day: string; impressions: number; clicks: number }) => ({
      day: r.day,
      impressions: Number(r.impressions),
      clicks: Number(r.clicks),
    }));
  } catch { return []; }
}

export async function getUserCampaignCantonStats(campaignId: string): Promise<{ canton: string; impressions: number; clicks: number }[]> {
  try {
    const { supabase, user } = await requireUser();
    const { data: owned } = await supabase.from("ad_campaigns").select("id").eq("id", campaignId).eq("user_id", user.id).maybeSingle();
    if (!owned) return [];
    const { data } = await supabase.rpc("get_campaign_canton_stats", { p_campaign_id: campaignId });
    return (data ?? []).map((r: { canton: string; impressions: number; clicks: number }) => ({
      canton: r.canton,
      impressions: Number(r.impressions),
      clicks: Number(r.clicks),
    }));
  } catch { return []; }
}

export async function createUserCampaign(
  _: unknown,
  formData: FormData,
): Promise<{ error?: string; campaignId?: string }> {
  try {
    if (!publiciteOuverte) return { error: (await tRequete())("pubs.eFerme") };
    const { supabase, user } = await requireUser();

    const format = String(formData.get("format") || "") as AdFormat;
    if (!["square", "swipe"].includes(format)) return { error: (await tRequete())("pubs.eFormat") };

    const headline = String(formData.get("headline") || "").trim();
    if (!headline) return { error: (await tRequete())("pubs.eTitre") };

    const rawCta = String(formData.get("cta_url") || "").trim();
    if (!rawCta) return { error: (await tRequete())("pubs.eUrl") };
    const cta_url = /^https?:\/\//i.test(rawCta) ? rawCta : `https://${rawCta}`;

    let target_cantons: string[] = [];
    let target_sectors: string[] = [];
    try { target_cantons = JSON.parse(String(formData.get("target_cantons") || "[]")); } catch { target_cantons = []; }
    try { target_sectors = JSON.parse(String(formData.get("target_sectors") || "[]")); } catch { target_sectors = []; }

    // Le prix est calculé ici, jamais lu dans le formulaire : un champ caché se
    // modifie, et celui-là dit combien on encaisse.
    const duree_jours = Number(formData.get("duree_jours") || 0);
    if (!dureeValide(duree_jours)) return { error: (await tRequete())("pubs.eDuree") };

    const start_date = String(formData.get("start_date") || new Date().toISOString().slice(0, 10));
    const end_date = dateDeFin(start_date, duree_jours);

    const daily_budget_chf = tarifEffectif(target_cantons, target_sectors, duree_jours);
    const total_budget_chf = prixForfait(target_cantons, target_sectors, duree_jours);

    // Aucun coût par affichage : on vend du temps, pas du volume. La campagne
    // s'arrête à sa date de fin, jamais par épuisement d'un budget.
    const cpm_chf = 0;

    let image_url = String(formData.get("image_url") || "").trim();
    const imageFile = formData.get("image_file");
    if (imageFile instanceof File && imageFile.size > 0) {
      const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
      const MAX_BYTES = 10 * 1024 * 1024;
      if (!ALLOWED_TYPES.includes(imageFile.type)) return { error: (await tRequete())("pubs.eImageFormat") };
      if (imageFile.size > MAX_BYTES) return { error: (await tRequete())("pubs.eImagePoids") };
      const EXT_MAP: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
      const ext = EXT_MAP[imageFile.type] ?? "jpg";
      const path = `ads/user_${user.id}/${randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("covers").upload(path, imageFile, { contentType: imageFile.type, upsert: false });
      if (!upErr) {
        const { data: pub } = supabase.storage.from("covers").getPublicUrl(path);
        image_url = pub.publicUrl;
      }
    }
    if (!image_url) return { error: (await tRequete())("pubs.eImage") };

    // Le filtre automatique passe avant l'insertion, donc avant tout paiement :
    // une annonce refusée ne doit pas laisser derrière elle une campagne à
    // payer. Sans clé configurée, il laisse passer et le signalement prend le
    // relais.
    const verdict = await verifierAnnonce({
      headline,
      bodyText: String(formData.get("body_text") || "") || null,
      imageUrl: image_url || null,
    });
    if (verdict.refusee) {
      return { error: `Cette annonce ne peut pas être diffusée : ${verdict.motif}.` };
    }

    const { data: inserted, error } = await supabase.from("ad_campaigns").insert({
      user_id: user.id,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      company_id: null as any,
      format,
      image_url,
      headline,
      body_text: String(formData.get("body_text") || "") || null,
      cta_label: String(formData.get("cta_label") || "En savoir plus").trim() || "En savoir plus",
      cta_url,
      target_cantons,
      target_sectors,
      daily_budget_chf,
      total_budget_chf,
      cpm_chf,
      start_date,
      end_date,
      status: "payment_pending",
    }).select("id").single();

    if (error || !inserted) return { error: error?.message ?? "Erreur lors de la création de la campagne" };
    revaliderPage("/profile/ads");
    revaliderPage("/espace-entreprise/publicites");
    return { campaignId: inserted.id };
  } catch (e) { return { error: (e as Error).message }; }
}

/** Une campagne telle que la lit getAdminCampaigns, relation entreprise comprise. */
type LigneCampagneAdmin = AdCampaign & {
  companies: { name: string | null; logo_url: string | null } | null;
};

export async function getAdminCampaigns(): Promise<{
  campaigns?: (AdCampaign & { company_name: string; company_logo: string | null })[]; error?: string;
}> {
  try {
    await requireAdmin();
    const admin = createAdminClient();
    // Les profils sont lus a part, et non joints.
    // ad_campaigns.user_id pointe sur auth.users, pas sur profiles : PostgREST
    // ne voit aucune cle etrangere entre les deux tables et refuse la jointure
    // ("Could not find a relationship"), ce qui vidait toute la page.
    const { data, error } = await admin
      .from("ad_campaigns")
      .select("*, companies(name, logo_url)")
      .order("created_at", { ascending: false });
    if (error) return { error: error.message };
    const lignes = (data ?? []) as unknown as LigneCampagneAdmin[];

    const idsAuteurs = [...new Set(lignes.map(c => c.user_id).filter(Boolean))] as string[];
    const auteurs = new Map<string, { full_name: string | null; username: string | null }>();
    if (idsAuteurs.length) {
      const { data: profils } = await admin
        .from("profiles")
        .select("id, full_name, username")
        .in("id", idsAuteurs);
      for (const p of (profils ?? []) as { id: string; full_name: string | null; username: string | null }[]) {
        auteurs.set(p.id, { full_name: p.full_name, username: p.username });
      }
    }

    return {
      campaigns: lignes.map((c) => {
        const auteur = c.user_id ? auteurs.get(c.user_id) : undefined;
        return {
          ...c,
          company_name: c.companies?.name ?? auteur?.full_name ?? auteur?.username ?? "Profil utilisateur",
          company_logo: c.companies?.logo_url ?? null,
        };
      }),
    };
  } catch (e) { return { error: (e as Error).message }; }
}

// Cached raw ad pool — uses adminClient (no cookies), shared across all requests.
// Financial fields stripped in getActiveAds() after cache hit.


/**
 * Les annonces à montrer à ce visiteur : tirées en base parmi celles qui le
 * concernent (format, canton, secteur, dates), au plus `limit`. Rien d'autre
 * n'est lu : le coût ne dépend pas du nombre d'annonces en diffusion.
 * Le tirage est gardé une minute par combinaison (format, canton, secteur),
 * puis l'ordre est rebattu à chaque visiteur.
 */
// Mémoire d'une minute, propre à chaque serveur. Le cache de données de Next
// avait gardé un résultat vide et le resservait sans fin : plus aucune
// publicité sur le site, sans la moindre erreur. Ici, un échec n'est jamais
// mémorisé, et une minute plus tard le tirage repart de la base.
const memoirePubs = new Map<string, { jusqua: number; pubs: PublicAdCampaign[] }>();
async function _tirerPubsCache(format: AdFormat, canton: string | null, secteur: string | null, nb: number): Promise<PublicAdCampaign[]> {
  const cle = `${format}|${canton ?? ""}|${secteur ?? ""}|${nb}`;
  const garde = memoirePubs.get(cle);
  if (garde && garde.jusqua > Date.now()) return garde.pubs;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (createAdminClient() as any).rpc("tirer_pubs", { p_format: format, p_canton: canton, p_secteur: secteur, p_nb: nb });
  if (error) throw new Error(error.message);
  const pubs = (data ?? []) as PublicAdCampaign[];
  memoirePubs.set(cle, { jusqua: Date.now() + 60_000, pubs });
  if (memoirePubs.size > 500) memoirePubs.clear();
  return pubs;
}

export async function getActiveAds(opts?: {
  format?: AdFormat;
  canton?: string;
  sector?: string;
  limit?: number;
}): Promise<PublicAdCampaign[]> {
  try {
    const canton = opts?.canton && /^[A-Z]{2}$/.test(opts.canton) ? opts.canton : null;
    const secteur = opts?.sector ? opts.sector.slice(0, 80) : null;
    const pool = [...await _tirerPubsCache(opts?.format ?? "square", canton, secteur, Math.min(opts?.limit ?? 10, 30))];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool;
  } catch (e) { console.error("[pubs] tirage impossible :", (e as Error).message); captureServerError(e, { action: "getActiveAds" }); return []; }
}

export async function getCampaignDailyStats(campaignId: string): Promise<{ day: string; impressions: number; clicks: number }[]> {
  try {
    const { supabase, companyId } = await requireBusiness();
    // Ownership check: ensure this campaign belongs to the calling business
    const { data: owned } = await supabase.from("ad_campaigns").select("id").eq("id", campaignId).eq("company_id", companyId).maybeSingle();
    if (!owned) return [];
    const { data } = await supabase.rpc("get_campaign_daily_stats", { p_campaign_id: campaignId });
    return (data ?? []).map((r: { day: string; impressions: number; clicks: number }) => ({
      day: r.day,
      impressions: Number(r.impressions),
      clicks: Number(r.clicks),
    }));
  } catch (e) { captureServerError(e, { action: "getCampaignDailyStats" }); return []; }
}

export async function getUserCampaignById(id: string): Promise<AdCampaign | null> {
  try {
    const { supabase, user } = await requireUser();
    const { data } = await supabase
      .from("ad_campaigns")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();
    return (data as unknown as AdCampaign) ?? null;
  } catch { return null; }
}

export async function getBusinessCampaignById(id: string): Promise<AdCampaign | null> {
  try {
    const { supabase, companyId } = await requireBusiness();
    const { data } = await supabase
      .from("ad_campaigns")
      .select("*")
      .eq("id", id)
      .eq("company_id", companyId)
      .maybeSingle();
    return (data as unknown as AdCampaign) ?? null;
  } catch { return null; }
}

/**
 * Met une campagne en pause, et retient quand.
 *
 * Depuis qu'on vend une durée d'affichage et non un budget, une pause sans
 * date était une destruction : les jours continuaient de courir, aucune
 * reprise n'existait, et la clôture nocturne ne regarde que les campagnes
 * actives. L'annonceur perdait ce qu'il avait payé, sans retour possible et
 * sans même recevoir son bilan.
 */
export async function pauseUserCampaign(id: string): Promise<{ error?: string }> {
  try {
    const { user } = await requireUser();
    // La base n'accorde aucune modification directe à l'annonceur (sinon il
    // pourrait passer une campagne impayée en « active »). Le serveur fait la
    // mise à jour, limitée à SA campagne et à l'état attendu.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (createAdminClient().from("ad_campaigns") as any)
      .update({ status: "paused", paused_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", user.id)
      .in("status", ["active", "pending"])
      .select("id");
    if (error) return { error: (await tRequete())("pubs.ePause") };
    if (!data?.length) return { error: (await tRequete())("pubs.ePausePas") };
    revaliderPage("/profile/ads");
    revaliderPage("/espace-entreprise/publicites");
    revalidateTag("ad-campaigns", {});
    return {};
  } catch (e) { return { error: (e as Error).message }; }
}

/**
 * Reprend une campagne en pause, et lui rend ses jours.
 *
 * La fin est repoussée d'autant de jours que la pause a duré : c'est ce qu'un
 * forfait de durée promet, sept jours d'affichage et non sept jours de
 * calendrier. Sans ce décalage, une pause d'une semaine sur une campagne d'une
 * semaine ne laisserait rien à reprendre.
 */
export async function reprendreCampagne(id: string): Promise<{ error?: string }> {
  try {
    const { supabase, user } = await requireUser();
    const { data: campagne } = await supabase
      .from("ad_campaigns")
      .select("end_date, paused_at, admin_note")
      .eq("id", id)
      .eq("user_id", user.id)
      .eq("status", "paused")
      .maybeSingle();
    if (!campagne) return { error: (await tRequete())("pubs.ePasEnPause") };
    // Suspendue après signalements : c'est l'équipe qui tranche, pas l'annonceur.
    if (estSuspendueParSignalements((campagne as { admin_note?: string | null }).admin_note)) {
      return { error: (await tRequete())("pubs.eSignalee") };
    }

    // Les types générés depuis la base ne connaissent pas encore paused_at :
    // la colonne vient d'être ajoutée et le fichier de types n'a pas été
    // régénéré. Le passage par unknown dit que la conversion est voulue.
    const c = campagne as unknown as { end_date: string | null; paused_at: string | null };
    let end_date = c.end_date;
    if (end_date && c.paused_at) {
      const jours = Math.max(0, Math.floor(
        (Date.now() - new Date(c.paused_at).getTime()) / 86400000,
      ));
      const fin = new Date(`${end_date}T00:00:00Z`);
      fin.setUTCDate(fin.getUTCDate() + jours);
      end_date = fin.toISOString().slice(0, 10);
    }

    // Même règle que la pause : seule une campagne payée puis mise en pause
    // peut repartir, et c'est le serveur qui la relance.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: maj, error } = await (createAdminClient().from("ad_campaigns") as any)
      .update({ status: "active", paused_at: null, end_date })
      .eq("id", id)
      .eq("user_id", user.id)
      .eq("status", "paused")
      .not("paid_at", "is", null)
      .select("id");
    if (error) return { error: (await tRequete())("pubs.eRelance") };
    if (!maj?.length) return { error: (await tRequete())("pubs.eRelancePas") };
    revaliderPage("/profile/ads");
    revaliderPage("/espace-entreprise/publicites");
    revalidateTag("ad-campaigns", {});
    return {};
  } catch (e) { return { error: (e as Error).message }; }
}

/**
 * Supprime une campagne restée impayée.
 *
 * La condition sur le statut est répétée ici alors que la politique de la base
 * la porte déjà. Ce n'est pas une garde de sécurité, la base s'en charge, mais
 * la seule façon de distinguer un refus d'un succès : une suppression bloquée
 * par la politique n'efface aucune ligne et ne lève aucune erreur. Sans ce
 * comptage, l'interface annoncerait « supprimée » à chaque fois.
 */
export async function deleteUserCampaign(id: string): Promise<{ error?: string }> {
  try {
    const { user } = await requireUser();
    // Suppressibles : jamais payée, terminée ou refusée. Une campagne en
    // diffusion, en pause ou en validation porte encore de l'argent engagé.
    // Suppression réelle (vues et clics partent en cascade), via le client
    // admin mais toujours filtrée sur l'auteur et le statut.
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("ad_campaigns")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id)
      .in("status", ["payment_pending", "completed", "rejected"])
      .select("image_url");
    if (error) return { error: (await tRequete())("pubs.eSuppression") };
    if (!data?.length) {
      return { error: (await tRequete())("pubs.eSuppressionPas") };
    }
    // Le visuel part aussi, sauf si une autre campagne (une relance) l'utilise encore.
    const image = data[0].image_url as string | null;
    const chemin = image?.split("/storage/v1/object/public/covers/")[1];
    if (image && chemin?.startsWith("ads/")) {
      const { count } = await admin.from("ad_campaigns").select("id", { count: "exact", head: true }).eq("image_url", image);
      if (!count) await admin.storage.from("covers").remove([decodeURIComponent(chemin)]);
    }
    revaliderPage("/profile/ads");
    revaliderPage("/espace-entreprise/publicites");
    return {};
  } catch (e) { return { error: (e as Error).message }; }
}

export async function pauseBusinessCampaign(id: string): Promise<{ error?: string }> {
  try {
    const { supabase, companyId } = await requireBusiness();
    const { error } = await supabase
      .from("ad_campaigns")
      .update({ status: "paused" })
      .eq("id", id)
      .eq("company_id", companyId)
      .in("status", ["active", "pending"]);
    if (error) return { error: error.message };
    return {};
  } catch (e) { return { error: (e as Error).message }; }
}

// ── Mutations ──────────────────────────────────────────────────────────────────

export async function createCampaign(
  _: unknown,
  formData: FormData,
): Promise<{ error?: string; campaignId?: string }> {
  try {
    if (!publiciteOuverte) return { error: (await tRequete())("pubs.eFerme") };
    const { supabase, companyId } = await requireBusiness();

    const format = String(formData.get("format") || "") as AdFormat;
    if (!["square", "swipe"].includes(format)) return { error: (await tRequete())("pubs.eFormat") };

    const headline = String(formData.get("headline") || "").trim();
    if (!headline) return { error: (await tRequete())("pubs.eTitre") };

    const rawCta = String(formData.get("cta_url") || "").trim();
    if (!rawCta) return { error: (await tRequete())("pubs.eUrl") };
    const cta_url = /^https?:\/\//i.test(rawCta) ? rawCta : `https://${rawCta}`;

    let target_cantons: string[] = [];
    let target_sectors: string[] = [];
    try { target_cantons = JSON.parse(String(formData.get("target_cantons") || "[]")); } catch { target_cantons = []; }
    try { target_sectors = JSON.parse(String(formData.get("target_sectors") || "[]")); } catch { target_sectors = []; }

    // Le prix est calculé ici, jamais lu dans le formulaire : un champ caché se
    // modifie, et celui-là dit combien on encaisse.
    const duree_jours = Number(formData.get("duree_jours") || 0);
    if (!dureeValide(duree_jours)) return { error: (await tRequete())("pubs.eDuree") };

    const start_date = String(formData.get("start_date") || new Date().toISOString().slice(0, 10));
    const end_date = dateDeFin(start_date, duree_jours);

    const daily_budget_chf = tarifEffectif(target_cantons, target_sectors, duree_jours);
    const total_budget_chf = prixForfait(target_cantons, target_sectors, duree_jours);

    // Aucun coût par affichage : on vend du temps, pas du volume. La campagne
    // s'arrête à sa date de fin, jamais par épuisement d'un budget.
    const cpm_chf = 0;

    // Image: file upload or URL
    let image_url = String(formData.get("image_url") || "").trim();
    const imageFile = formData.get("image_file");
    if (imageFile instanceof File && imageFile.size > 0) {
      const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
      const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
      if (!ALLOWED_TYPES.includes(imageFile.type)) return { error: (await tRequete())("pubs.eImageFormat") };
      if (imageFile.size > MAX_BYTES) return { error: (await tRequete())("pubs.eImagePoids") };
      const EXT_MAP: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
      const ext = EXT_MAP[imageFile.type] ?? "jpg";
      const path = `ads/${companyId}/${randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("covers").upload(path, imageFile, { contentType: imageFile.type, upsert: false });
      if (!upErr) {
        const { data: pub } = supabase.storage.from("covers").getPublicUrl(path);
        image_url = pub.publicUrl;
      }
    }
    if (!image_url) return { error: (await tRequete())("pubs.eImage") };

    const { data: inserted, error } = await supabase.from("ad_campaigns").insert({
      company_id: companyId,
      format,
      image_url,
      headline,
      body_text: String(formData.get("body_text") || "") || null,
      cta_label: String(formData.get("cta_label") || "En savoir plus").trim() || "En savoir plus",
      cta_url,
      target_cantons,
      target_sectors,
      daily_budget_chf,
      total_budget_chf,
      cpm_chf,
      start_date,
      end_date,
      status: "payment_pending",
    }).select("id").single();

    if (error || !inserted) return { error: error?.message ?? "Erreur lors de la création de la campagne" };
    return { campaignId: inserted.id };
  } catch (e) { return { error: (e as Error).message }; }
}

export async function adminSetCampaignStatus(
  campaignId: string,
  status: "active" | "paused" | "rejected",
  note?: string,
): Promise<{ error?: string }> {
  try {
    await requireAdmin();
    const admin = createAdminClient();
    const { data: lue } = await admin.from("ad_campaigns")
      .select("status, end_date, paused_at, daily_budget_chf, total_budget_chf, stripe_session_id, paid_at")
      .eq("id", campaignId).maybeSingle();
    const camp = lue as unknown as {
      status: string; end_date: string | null; paused_at: string | null;
      daily_budget_chf: number | string; total_budget_chf: number | string;
      stripe_session_id: string | null; paid_at: string | null;
    } | null;
    if (!camp) return { error: (await tRequete())("pubs.eIntrouvable") };
    if (status === "active" && camp.status === "payment_pending") return { error: (await tRequete())("pubs.eNonPayee") };

    const maj: Record<string, unknown> = { status, admin_note: note ?? null };

    // Rétablie après une pause : elle retrouve les jours perdus pendant l'examen.
    if (status === "active" && camp.status === "paused") {
      maj.end_date = decalerFin(camp.end_date, camp.paused_at);
      maj.paused_at = null;
    }

    // Refusée après paiement : les jours qui n'ont pas été diffusés sont
    // remboursés. Le remboursement passe avant la mise à jour : s'il échoue,
    // rien ne change et l'admin peut réessayer (clé d'idempotence Stripe).
    if (status === "rejected" && camp.paid_at && camp.stripe_session_id && camp.status !== "rejected") {
      const montant = montantARembourser(camp);
      if (montant > 0) {
        if (!process.env.STRIPE_SECRET_KEY) return { error: "Stripe n'est pas configuré : remboursement impossible." };
        const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
        const session = await stripe.checkout.sessions.retrieve(camp.stripe_session_id);
        const pi = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
        if (!pi) return { error: "Paiement Stripe introuvable : remboursement impossible." };
        await stripe.refunds.create(
          { payment_intent: pi, amount: Math.round(montant * 100), metadata: { campaign_id: campaignId } },
          { idempotencyKey: `remboursement-campagne-${campaignId}` },
        );
        maj.admin_note = [note, `Remboursé : ${montant.toFixed(2)} CHF.`].filter(Boolean).join(" ");
      }
    }

    // paused_at n'est pas encore dans les types générés.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (admin.from("ad_campaigns") as any).update(maj).eq("id", campaignId);
    if (error) return { error: error.message };
    revaliderPage("/admin/ads");
    revaliderPage("/explore");
    return {};
  } catch (e) { return { error: (e as Error).message }; }
}

/**
 * Admin : prolonger une campagne de quelques mois (campagnes facturées hors
 * Stripe, renouvelées par périodes de 3 mois). La prolongation part de la
 * date de fin si elle est encore à venir, sinon d'aujourd'hui ; une campagne
 * terminée repart en diffusion.
 */
export async function adminProlongerCampagne(campaignId: string, mois = 3): Promise<{ error?: string; fin?: string }> {
  try {
    await requireAdmin();
    if (!Number.isInteger(mois) || mois < 1 || mois > 12) return { error: "Durée invalide." };
    const admin = createAdminClient();
    const { data } = await admin.from("ad_campaigns").select("status, end_date").eq("id", campaignId).maybeSingle();
    const camp = data as { status: string; end_date: string | null } | null;
    if (!camp) return { error: (await tRequete())("pubs.eIntrouvable") };
    if (camp.status === "rejected" || camp.status === "payment_pending") return { error: "Seule une campagne active, en pause ou terminée se prolonge." };
    const aujourdhui = new Date().toISOString().slice(0, 10);
    const depart = camp.end_date && camp.end_date > aujourdhui ? camp.end_date : aujourdhui;
    const d = new Date(`${depart}T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + mois);
    const fin = d.toISOString().slice(0, 10);
    const maj: Record<string, unknown> = { end_date: fin };
    if (camp.status === "completed") maj.status = "active";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (admin.from("ad_campaigns") as any).update(maj).eq("id", campaignId);
    if (error) return { error: error.message };
    revaliderPage("/admin/ads");
    revaliderPage("/explore");
    return { fin };
  } catch (e) { return { error: (e as Error).message }; }
}

const AD_RL_WINDOW_MIN = 10;

export async function trackAdImpression(campaignId: string): Promise<void> {
  try {
    const h = await headers();
    const adresse = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    // Jamais l'adresse IP elle-même : une empreinte qui change chaque jour
    // suffit à ne pas compter deux fois, et ne permet pas de suivre quelqu'un.
    const ip = adresse ? empreinteDuJour(adresse, "") : null;

    const [supabase, geo] = await Promise.all([createClient(), getViewerGeo()]);
    const { data: { user } } = await supabase.auth.getUser();

    // Limite : une impression par IP, par campagne, toutes les 10 minutes.
    //
    // Ce comptage passe par la clé de service, et il le faut. La politique de
    // lecture de ad_impressions ne laisse lire que le propriétaire de la
    // campagne : avec le client soumis aux RLS, un visiteur ordinaire lisait
    // toujours zéro et la limite ne se déclenchait jamais. Vérifié en
    // production, l'API renvoyait « Content-Range: */0 » alors que la ligne
    // existait. L'annonceur était donc facturé à chaque rechargement de page.
    if (ip) {
      const since = new Date(Date.now() - AD_RL_WINDOW_MIN * 60_000).toISOString();
      const { count } = await createAdminClient()
        .from("ad_impressions")
        .select("id", { count: "exact", head: true })
        .eq("campaign_id", campaignId)
        .eq("viewer_ip", ip)
        .gte("viewed_at", since);
      if ((count ?? 0) > 0) return;
    }

    const { error: insErr } = await createAdminClient().from("ad_impressions").insert({
      campaign_id: campaignId,
      user_id: user?.id ?? null,
      viewer_canton: geo.canton,
      viewer_city: geo.city,
      viewer_ip: ip,
    });
    // 23505 = unique_violation (DB-level dedup for logged-in users)
    if (insErr && (insErr as { code?: string }).code !== "23505") {
      captureServerError(insErr, { action: "trackAdImpression", step: "insert", campaignId });
    }
    if (!insErr) {
      // Par la clé de service : le droit d'exécution a été retiré à anon et
      // authenticated. La clé anon est publique, et PostgREST exposait cette
      // fonction sur /rest/v1/rpc — n'importe qui pouvait donc l'appeler en
      // boucle et vider le budget d'un annonceur, sans passer par la limite
      // par IP ci-dessus. Les vérifications restent celles de cette fonction.
      await createAdminClient().rpc("increment_ad_impression", { p_campaign_id: campaignId });
    }
  } catch (e) { captureServerError(e, { action: "trackAdImpression" }); }
}

export async function trackAdClick(campaignId: string): Promise<void> {
  try {
    const h = await headers();
    const adresse = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    // Jamais l'adresse IP elle-même : une empreinte qui change chaque jour
    // suffit à ne pas compter deux fois, et ne permet pas de suivre quelqu'un.
    const ip = adresse ? empreinteDuJour(adresse, "") : null;

    const [supabase, geo] = await Promise.all([createClient(), getViewerGeo()]);
    const { data: { user } } = await supabase.auth.getUser();

    // Même correction que pour les impressions : le comptage doit passer par
    // la clé de service, sinon la limite lit toujours zéro.
    if (ip) {
      const since = new Date(Date.now() - AD_RL_WINDOW_MIN * 60_000).toISOString();
      const { count } = await createAdminClient()
        .from("ad_clicks")
        .select("id", { count: "exact", head: true })
        .eq("campaign_id", campaignId)
        .eq("viewer_ip", ip)
        .gte("clicked_at", since);
      if ((count ?? 0) > 0) return;
    }

    const { error: clkErr } = await createAdminClient().from("ad_clicks").insert({
      campaign_id: campaignId,
      user_id: user?.id ?? null,
      viewer_canton: geo.canton,
      viewer_ip: ip,
    });
    // Une insertion en échec était jusqu'ici parfaitement silencieuse, alors
    // que le pendant côté impressions est signalé. Un clic perdu ne se voyait
    // donc nulle part : ni dans les compteurs, ni dans les alertes.
    if (clkErr) {
      captureServerError(clkErr, { action: "trackAdClick", step: "insert", campaignId });
    } else {
      // Voir trackAdImpression : appel par la clé de service, l'exécution
      // publique de cette fonction a été retirée.
      await createAdminClient().rpc("increment_ad_click", { p_campaign_id: campaignId });
    }
  } catch (e) { captureServerError(e, { action: "trackAdClick" }); }
}

export async function getCampaignCantonStats(campaignId: string): Promise<{ canton: string; impressions: number; clicks: number }[]> {
  try {
    const { supabase, companyId } = await requireBusiness();
    const { data: owned } = await supabase.from("ad_campaigns").select("id").eq("id", campaignId).eq("company_id", companyId).maybeSingle();
    if (!owned) return [];
    const { data } = await supabase.rpc("get_campaign_canton_stats", { p_campaign_id: campaignId });
    return (data ?? []).map((r: { canton: string; impressions: number; clicks: number }) => ({
      canton: r.canton,
      impressions: Number(r.impressions),
      clicks: Number(r.clicks),
    }));
  } catch { return []; }
}
